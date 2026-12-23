import { NextResponse } from "next/server"
import { createClient } from "@/lib/supabase/server"
import { ensureHousehold } from "@/lib/supabase/household"
import { recordAuditEvent } from "@/lib/office/supabase/record-audit-event"
import { checkRateLimitDurable } from "@/lib/rate-limit-durable"
import { parsePublicLetterClaim, PUBLIC_LETTER_CLAIM_MAX_BYTES } from "@/lib/letters/public-letter"

const json = (body: Record<string, unknown>, status: number) => NextResponse.json(body, { status, headers: { "Cache-Control": "no-store" } })

/**
 * POST /api/public/letter/claim — a visitor who just registered keeps the explanation they were
 * shown: it becomes one of their own letters (text only, no original file), so the existing
 * deadline reminders and the letter page work for it. Signed-in only; lands in the caller's
 * own household.
 */
export async function POST(request: Request) {
  try {
    const supabase = await createClient()
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) return json({ code: "LETTER_NOT_AUTHENTICATED" }, 401)

    const rate = await checkRateLimitDurable(`public-letter-claim:user:${user.id}`, { limit: 10, windowMs: 60 * 60_000 })
    if (!rate.allowed) return json({ code: "LETTER_RATE_LIMITED" }, 429)

    const serialized = await request.text()
    if (serialized.length > PUBLIC_LETTER_CLAIM_MAX_BYTES + 1_000) return json({ code: "LETTER_REQUEST_INVALID" }, 400)
    let raw: unknown
    try {
      raw = JSON.parse(serialized)
    } catch {
      return json({ code: "LETTER_REQUEST_INVALID" }, 400)
    }
    const stored = parsePublicLetterClaim(raw, serialized)
    if (!stored) return json({ code: "LETTER_REQUEST_INVALID" }, 400)

    const householdId = await ensureHousehold(supabase)
    const documentId = crypto.randomUUID()
    const { error: documentError } = await supabase.from("documents").insert({
      id: documentId,
      household_id: householdId,
      original_filename: stored.explanation.subject.slice(0, 120) || "letter",
      mime_type: "text/plain",
      size_bytes: 0,
      // No object is stored: the explanation is the record. The path is only the unique key.
      storage_path: `households/${householdId}/documents/${documentId}/explained-letter`,
      document_type: "other",
      processing_status: "uploaded",
      extraction_status: "not_started",
    })
    if (documentError) return json({ code: "SCHEMA_NOT_VERIFIED" }, 503)

    const { error: resultError } = await supabase
      .from("document_analysis_results")
      .insert({ document_id: documentId, user_id: user.id, result: stored, source: "ai" })
    if (resultError) {
      await supabase.from("documents").delete().eq("id", documentId).eq("household_id", householdId)
      return json({ code: "SCHEMA_NOT_VERIFIED" }, 503)
    }

    await recordAuditEvent(supabase, {
      actorId: user.id,
      action: "document.explained",
      metadata: { entityType: "document", entityId: documentId, summary: "Public letter explanation claimed", source: "public", locale: stored.locale },
    })
    return json({ documentId, locale: stored.locale }, 201)
  } catch {
    return json({ code: "LETTER_CLAIM_FAILED" }, 503)
  }
}
