/**
 * What the mail provider (Brevo inbound parsing) posts, turned into case messages.
 * Everything outside is passed in, so a test drives it without network or database.
 */
import { createHash } from "node:crypto"
import { z } from "zod"
import { caseOfAddress, type InboundConfig } from "./address"
import { formatReply, MAIL_REPLY_KEY, type OfficeReply } from "./message"

const mailbox = z.object({ Address: z.string().max(320), Name: z.string().max(320).nullish() })
const item = z.object({
  MessageId: z.string().max(1000).nullish(),
  From: mailbox,
  To: z.array(mailbox).nullish(),
  Cc: z.array(mailbox).nullish(),
  Recipients: z.array(z.union([z.string(), mailbox])).nullish(),
  Subject: z.string().nullish(),
  SentAtDate: z.string().nullish(),
  RawTextBody: z.string().nullish(),
  ExtractedMarkdownMessage: z.string().nullish(),
  RawHtmlBody: z.string().nullish(),
  SpamScore: z.number().nullish(),
  Spam: z.object({ Score: z.number().nullish() }).nullish(),
  Attachments: z.array(z.object({ Name: z.string().max(300).nullish(), ContentType: z.string().nullish(), ContentLength: z.number().nullish(), DownloadToken: z.string().nullish() })).nullish(),
})
export const inboundSchema = z.object({ items: z.array(z.unknown()).max(20) })
export type InboundItem = z.infer<typeof item>

/** A case takes no more answers than this, so a loop or a flood stops. */
export const MAX_REPLIES_PER_CASE = 50
const SPAM_SCORE = 8

export type InboundAttachment = { name: string; contentType: string; size: number; token: string }

export type InboundDeps = {
  /** The case's owner and language, null when there is no such case. */
  findCase(caseId: string): Promise<{ ownerId: string; locale: string } | null>
  /** Whether this answer is filed already, and how many the case holds. */
  seen(caseId: string, key: string): Promise<{ filed: boolean; count: number }>
  /** The copy to the person's own mailbox. Throws when it did not go. */
  copyToOwner(input: { ownerId: string; caseId: string; locale: string; reply: OfficeReply; attachments: InboundAttachment[] }): Promise<void>
  file(input: { ownerId: string; caseId: string; locale: string; content: string; key: string }): Promise<void>
}

const stripHtml = (html: string) => html.replace(/<(style|script)[\s\S]*?<\/\1>/gi, " ").replace(/<br\s*\/?>|<\/(p|div|tr|li)>/gi, "\n").replace(/<[^>]+>/g, " ").replace(/&nbsp;/g, " ").replace(/&amp;/g, "&").replace(/[ \t]+/g, " ")

const addresses = (mail: InboundItem) => [...(mail.Recipients ?? []), ...(mail.To ?? []), ...(mail.Cc ?? [])].map((entry) => (typeof entry === "string" ? entry : entry.Address))

export type ReceiveResult = "filed" | "duplicate" | "ignored"

export async function receiveMail(raw: unknown, config: InboundConfig, deps: InboundDeps): Promise<ReceiveResult> {
  const parsed = item.safeParse(raw)
  if (!parsed.success) return "ignored"
  const mail = parsed.data
  if ((mail.SpamScore ?? mail.Spam?.Score ?? 0) >= SPAM_SCORE) return "ignored"
  const caseId = addresses(mail).map((address) => caseOfAddress(address, config)).find(Boolean)
  if (!caseId) return "ignored"
  const owned = await deps.findCase(caseId)
  if (!owned) return "ignored"

  const text = (mail.RawTextBody?.trim() || mail.ExtractedMarkdownMessage?.trim() || stripHtml(mail.RawHtmlBody ?? "").trim()).slice(0, 20_000)
  const id = mail.MessageId?.trim() || `${mail.From.Address}\n${mail.SentAtDate}\n${mail.Subject}\n${text}`
  const key = `${MAIL_REPLY_KEY}${createHash("sha256").update(id).digest("hex").slice(0, 32)}`
  const { filed, count } = await deps.seen(caseId, key)
  if (filed) return "duplicate"
  if (count >= MAX_REPLIES_PER_CASE) return "ignored"

  const attachments = (mail.Attachments ?? []).map((file) => ({ name: file.Name?.trim() || "Anhang", contentType: file.ContentType || "application/octet-stream", size: file.ContentLength ?? 0, token: file.DownloadToken ?? "" }))
  const reply: OfficeReply = { name: mail.From.Name?.trim() || mail.From.Address, email: mail.From.Address, subject: mail.Subject?.trim() || "", attachments: attachments.map((file) => file.name), text }
  // The copy first: if it fails the provider posts again, and nothing is lost.
  await deps.copyToOwner({ ownerId: owned.ownerId, caseId, locale: owned.locale, reply, attachments })
  await deps.file({ ownerId: owned.ownerId, caseId, locale: owned.locale, content: formatReply(reply), key })
  return "filed"
}
