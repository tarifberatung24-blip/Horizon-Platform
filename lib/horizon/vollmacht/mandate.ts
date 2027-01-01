/** The Vollmacht of a case that the phone consultant may rely on: signed, sent, not revoked, not expired. */
import type { SupabaseClient } from "@supabase/supabase-js"
import { CASE_TEMPLATE_KEY, effectiveStatus } from "./mvp"

export type SentMandate = { sentAt: string; recipient: string; reference: string }

export async function sentMandate(supabase: SupabaseClient, userId: string, caseId: string, now = new Date()): Promise<SentMandate | null> {
  const { data: templates } = await supabase.from("vollmacht_templates").select("id").eq("template_key", CASE_TEMPLATE_KEY)
  const ids = (templates ?? []).map((row) => row.id)
  if (!ids.length) return null
  const { data, error } = await supabase
    .from("vollmacht_documents")
    .select("status,send_status,send_recipient,send_outcome_at,document_reference,customer_data")
    .eq("case_id", caseId)
    .eq("user_id", userId)
    .in("template_id", ids)
    .eq("send_status", "sent")
  if (error) return null
  const valid = (data ?? []).find((row) => effectiveStatus({ status: row.status, expiryDate: (row.customer_data as { expiryDate?: string }).expiryDate ?? null }, now) === "signed")
  if (!valid?.send_outcome_at || !valid.send_recipient) return null
  return { sentAt: valid.send_outcome_at, recipient: valid.send_recipient, reference: valid.document_reference }
}

/** What the consultant is told, so it can say that the Vollmacht went out. */
export function mandateLine({ sentAt, recipient, reference }: SentMandate): string {
  const date = new Intl.DateTimeFormat("de-DE", { timeZone: "Europe/Berlin", day: "2-digit", month: "2-digit", year: "numeric" }).format(new Date(sentAt))
  return `Vollmacht verschickt: unterschrieben und am ${date} per E-Mail an ${recipient} geschickt (Referenz ${reference}).`
}
