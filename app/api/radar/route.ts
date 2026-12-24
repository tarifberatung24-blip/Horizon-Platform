import { NextResponse } from "next/server"
import { createClient } from "@/lib/supabase/server"
import { ensureHousehold } from "@/lib/supabase/household"
import { getKintexRadarSignals } from "@/lib/kintex-radar"

export async function GET() {
  try {
    const supabase = await createClient()
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) return NextResponse.json({ code: "RADAR_NOT_AUTHENTICATED" }, { status: 401 })
    const householdId = await ensureHousehold(supabase)
    const { data: contracts, error } = await supabase.from("contracts")
      .select("id,title,category,monthly_amount,status,end_date,cancellation_deadline,review_status")
      .eq("household_id", householdId)
    if (error) return NextResponse.json({ code: "SCHEMA_NOT_VERIFIED" }, { status: 503 })
    const signals = getKintexRadarSignals(contracts ?? [])
    const rows = signals.map((signal) => {
      const separator = signal.id.lastIndexOf("-")
      const contractId = separator > 0 ? signal.id.slice(0, separator) : signal.id
      return {
        household_id: householdId,
        contract_id: contractId,
        signal_key: signal.id.slice(separator + 1),
        title: signal.title,
        detail: signal.detail,
        tone: signal.tone,
        rule_version: "v1",
        observed_at: new Date().toISOString(),
        resolved_at: null,
      }
    })
    // Keep the time a signal was first seen: new signals are inserted, existing rows are
    // left alone. Signals that no longer apply are closed, and a closed one that comes
    // back opens a new episode.
    if (rows.length) {
      const { error: historyError } = await supabase.from("contract_radar_history").upsert(rows, { onConflict: "contract_id,signal_key,rule_version", ignoreDuplicates: true })
      if (historyError) return NextResponse.json({ code: "RADAR_HISTORY_SAVE_FAILED" }, { status: 502 })
    }
    const { data: stored } = await supabase.from("contract_radar_history")
      .select("id,contract_id,signal_key,resolved_at")
      .eq("household_id", householdId)
      .eq("rule_version", "v1")
      .limit(500)
    const current = new Set(rows.map((row) => `${row.contract_id}:${row.signal_key}`))
    const nowIso = new Date().toISOString()
    const toClose: string[] = []
    const toReopen: string[] = []
    for (const row of (stored ?? []) as Array<{ id: string; contract_id: string; signal_key: string; resolved_at: string | null }>) {
      const active = current.has(`${row.contract_id}:${row.signal_key}`)
      if (!active && row.resolved_at === null) toClose.push(row.id)
      if (active && row.resolved_at !== null) toReopen.push(row.id)
    }
    if (toClose.length) await supabase.from("contract_radar_history").update({ resolved_at: nowIso }).in("id", toClose)
    if (toReopen.length) await supabase.from("contract_radar_history").update({ resolved_at: null, observed_at: nowIso }).in("id", toReopen)
    const { data: history } = await supabase.from("contract_radar_history")
      .select("id,contract_id,signal_key,title,detail,tone,rule_version,observed_at,resolved_at")
      .eq("household_id", householdId)
      .order("observed_at", { ascending: false })
      .limit(50)
    return NextResponse.json({ signals, history: history ?? [] })
  } catch {
    return NextResponse.json({ code: "RADAR_FAILED" }, { status: 502 })
  }
}
