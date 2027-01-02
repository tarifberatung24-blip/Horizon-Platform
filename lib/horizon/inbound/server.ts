/**
 * The database and mail side of an incoming answer. The mail provider has no user session,
 * so this is the one place that writes a case message with the service role — only into the
 * case whose signed address the mail was sent to.
 */
import "server-only"

import type { SupabaseClient } from "@supabase/supabase-js"
import { createAdminClient } from "@/lib/office/supabase/admin"
import { resolveSmtpConfig } from "@/lib/horizon/connectors/store"
import { createSmtpProvider } from "@/lib/horizon/send/smtp-provider"
import type { EmailAttachment } from "@/lib/horizon/send/provider"
import type { InboundConfig } from "./address"
import { MAIL_REPLY_KEY } from "./message"
import type { InboundAttachment, InboundDeps } from "./receive"

const ATTACHMENTS_MAX_BYTES = 15 * 1024 * 1024
const SITE = "https://horizon-platform.de"

async function download(files: InboundAttachment[], apiKey: string): Promise<{ got: EmailAttachment[]; missing: string[] }> {
  const got: EmailAttachment[] = []
  const missing: string[] = []
  let total = 0
  for (const file of files) {
    if (!file.token || total + file.size > ATTACHMENTS_MAX_BYTES) {
      missing.push(file.name)
      continue
    }
    const response = await fetch(`https://api.brevo.com/v3/inbound/attachments/${encodeURIComponent(file.token)}`, { headers: { "api-key": apiKey }, signal: AbortSignal.timeout(20_000), cache: "no-store" })
    // A mail whose files cannot be fetched now is fetched again: the provider retries.
    if (!response.ok) throw new Error("inbound_attachment_failed")
    const bytes = new Uint8Array(await response.arrayBuffer())
    total += bytes.byteLength
    got.push({ storagePath: "inbound/inline", filename: file.name, contentType: file.contentType, sizeBytes: bytes.byteLength, sha256: "", bytes })
  }
  return { got, missing }
}

/** The first lines of the copy: where to answer, and what "Reply" in the mailbox does. */
export function copyIntro(locale: string, { name, email }: { name: string; email: string }): string {
  return locale === "de"
    ? `Antwort von ${name} <${email}>.\nBitte antworten Sie in Horizon. Wenn Sie hier auf „Antworten“ klicken, geht Ihre E-Mail direkt an ${email} und Horizon sieht sie nicht.\nIn Horizon öffnen:`
    : `Отговор от ${name} <${email}>.\nОтговорете от Horizon. Ако натиснете „Отговор“ тук, писмото ви отива направо до ${email} и Horizon не го вижда.\nОтворете в Horizon:`
}

export function createInboundDeps(config: InboundConfig): InboundDeps | null {
  // Untyped: user_email_connections is not in the generated office types.
  const admin = createAdminClient() as unknown as SupabaseClient | null
  if (!admin) return null
  return {
    async findCase(caseId) {
      const { data, error } = await admin.from("cases").select("owner_id,conversation_locale").eq("id", caseId).maybeSingle()
      if (error) throw new Error("inbound_case_lookup_failed")
      return data ? { ownerId: data.owner_id as string, locale: data.conversation_locale === "de" ? "de" : "bg" } : null
    },
    async seen(caseId, key) {
      const { data, error } = await admin.from("case_messages").select("idempotency_key").eq("case_id", caseId).like("idempotency_key", `${MAIL_REPLY_KEY}%`)
      if (error) throw new Error("inbound_lookup_failed")
      return { filed: (data ?? []).some((row) => row.idempotency_key === key), count: data?.length ?? 0 }
    },
    async copyToOwner({ ownerId, caseId, locale, reply, attachments }) {
      const smtp = await resolveSmtpConfig()
      if (!smtp.config.ok) throw new Error("inbound_copy_unavailable")
      const { data: connection } = await admin.from("user_email_connections").select("email").eq("user_id", ownerId).eq("provider", "google").maybeSingle()
      const to = (connection?.email as string | undefined) ?? (await admin.auth.admin.getUserById(ownerId)).data.user?.email
      if (!to) return
      const { got, missing } = await download(attachments, config.apiKey)
      const link = `${SITE}/${locale}/dashboard?case=${caseId}`
      const intro = copyIntro(locale, reply)
      const note = !missing.length ? "" : locale === "de" ? `\n\nNicht angehängt (zu groß): ${missing.join(", ")}` : `\n\nНе са прикачени (твърде големи): ${missing.join(", ")}`
      const sent = await createSmtpProvider(smtp.config).send({
        to,
        // The copy comes from a mailbox nobody reads: "Reply" has to reach the office.
        replyTo: reply.email,
        subject: `${locale === "de" ? "Antwort von" : "Отговор от"} ${reply.name}: ${reply.subject}`.slice(0, 200),
        body: `${intro}\n${link}${note}\n\n----------\n\n${reply.text}`,
        attachments: got,
      })
      if (sent.status !== "SENT") throw new Error("inbound_copy_failed")
    },
    async file({ ownerId, caseId, locale, content, key }) {
      const { error } = await admin.from("case_messages").insert({ owner_id: ownerId, case_id: caseId, role: "assistant", locale, content, idempotency_key: key })
      // 23505: the same mail arrived twice at once.
      if (error && error.code !== "23505") throw new Error("inbound_save_failed")
    },
  }
}
