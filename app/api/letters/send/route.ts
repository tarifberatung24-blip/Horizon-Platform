import { NextResponse } from "next/server"
import { createClient } from "@/lib/supabase/server"
import { resolveGoogleProvider } from "@/lib/horizon/send/registry"
import { checkRecipient } from "@/lib/horizon/send/recipient"
import { redactRecipient } from "@/lib/horizon/send/recipient"
import { computeSha256 } from "@/lib/horizon/pdf/source"
import { recordAuditEvent } from "@/lib/office/supabase/record-audit-event"
import { DocumentValidationError, validateDocument } from "@/lib/documents/validation"
import { SENT_MESSAGE_KEY } from "@/lib/chat/stored-email"
import { createCaseEngine } from "@/lib/horizon/case"
import { createHash } from "node:crypto"
import { chatCaseTitle } from "@/lib/chat/turn"
import { inboundConfig, replyAddress } from "@/lib/horizon/inbound/address"
import { MAIL_SENT_TEXT_KEY } from "@/lib/horizon/inbound/message"
import { UUID_PATTERN } from "@/lib/letters/explanation"
import { checkRateLimit } from "@/lib/rate-limit"
import {
  OUTGOING_MAX_BODY,
  remainingPlaceholders,
  safeAttachmentName,
  sanitizeSubject,
  type OutgoingSendCode,
} from "@/lib/letters/outgoing-mail"

export const runtime = "nodejs"

const json = (body: { code: OutgoingSendCode } | Record<string, unknown>, status: number, headers?: Record<string, string>) =>
  NextResponse.json(body, { status, headers: { "Cache-Control": "no-store", ...headers } })

const text = (value: FormDataEntryValue | null) => (typeof value === "string" ? value : "")

/** Whether an answer to a letter sent here comes back into the chat; the form says so before sending. */
export async function GET() {
  return json({ replyInChat: Boolean(inboundConfig()) }, 200)
}

/** The same letter sent again finds the same case. */
function letterRequestId(...parts: string[]): string {
  const hex = createHash("sha256").update(parts.join("\n")).digest("hex")
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-4${hex.slice(13, 16)}-8${hex.slice(17, 20)}-${hex.slice(20, 32)}`
}

/**
 * The case an answer belongs to: the conversation the letter was written in, else a new one
 * named after the subject. Null when it cannot be saved; the letter then goes out as before.
 */
async function answerCase(caseId: string, recipient: string, subject: string, body: string) {
  try {
    const engine = await createCaseEngine()
    if (!engine.repository) return null
    const given = UUID_PATTERN.test(caseId) ? (await engine.repository.getMine(caseId)).data : null
    if (given) return { repository: engine.repository, case: given, created: false }
    const serviceRequestId = letterRequestId(recipient, subject, body)
    const made = await engine.repository.createCase({ title: chatCaseTitle(subject), module: "general", intent: "explanation", uiLocale: "bg", conversationLocale: "bg", serviceRequestId })
    const own = made.data ?? (await engine.repository.findCaseByServiceRequestId(serviceRequestId)).data
    return own ? { repository: engine.repository, case: own, created: true } : null
  } catch {
    return null
  }
}

/**
 * POST /api/letters/send — sends one confirmed letter from the caller's own
 * connected Gmail, optionally with the scanned or uploaded document attached.
 *
 * The caller's session is the only authorization. Nothing is sent unless the
 * request carries both explicit confirmations (this recipient, this German text);
 * the recipient is never derived and the text is never changed here. The text is
 * what the user approved on screen, so it is not logged; the audit event keeps a
 * redacted recipient and sizes only.
 */
export async function POST(request: Request) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return json({ code: "AUTHENTICATION_REQUIRED" }, 401)

  const rate = checkRateLimit(`letters-send:${user.id}`, { limit: 5, windowMs: 10 * 60_000 })
  if (!rate.allowed) return json({ code: "RATE_LIMITED", retryAfter: rate.retryAfter }, 429, { "Retry-After": String(rate.retryAfter) })

  let form: FormData
  try {
    form = await request.formData()
  } catch {
    return json({ code: "SEND_REQUEST_INVALID" }, 400)
  }

  const body = text(form.get("body")).replace(/\r\n/g, "\n").trim()
  const subject = sanitizeSubject(text(form.get("subject")))
  if (!body || body.length > OUTGOING_MAX_BODY || !subject) return json({ code: "SEND_REQUEST_INVALID" }, 400)

  const recipient = checkRecipient({ recipient: text(form.get("to")), confirmed: form.get("confirmRecipient") === "true" })
  if (!recipient.ok) return json({ code: recipient.code }, 400)
  if (form.get("confirmContent") !== "true") return json({ code: "CONTENT_NOT_CONFIRMED" }, 400)
  if (remainingPlaceholders(body).length > 0) return json({ code: "PLACEHOLDERS_REMAIN" }, 400)

  let attachment: { filename: string; contentType: string; bytes: Uint8Array } | null = null
  const file = form.get("file")
  if (file instanceof File && file.size > 0) {
    try {
      const metadata = await validateDocument(file)
      attachment = {
        filename: safeAttachmentName(metadata.name, metadata.type === "application/pdf" ? "document.pdf" : "document"),
        contentType: metadata.type,
        bytes: new Uint8Array(await file.arrayBuffer()),
      }
    } catch (error) {
      if (error instanceof DocumentValidationError) return json({ code: error.code }, 400)
      return json({ code: "SEND_REQUEST_INVALID" }, 400)
    }
  }

  let provider = null
  try {
    provider = await resolveGoogleProvider(user.id)
  } catch {
    provider = null
  }
  if (!provider) return json({ code: "CUSTOMER_GMAIL_UNAVAILABLE" }, 409)

  const inbound = inboundConfig()
  const answers = inbound ? await answerCase(text(form.get("caseId")), recipient.to, subject, body) : null

  let outcome
  try {
    outcome = await provider.send({
      to: recipient.to,
      subject,
      body,
      replyTo: inbound && answers ? replyAddress(answers.case.id, inbound) : undefined,
      attachments: attachment
        ? [{
            storagePath: "letters-send/inline",
            filename: attachment.filename,
            contentType: attachment.contentType,
            sizeBytes: attachment.bytes.byteLength,
            sha256: await computeSha256(attachment.bytes),
            bytes: attachment.bytes,
          }]
        : [],
    })
  } catch {
    return json({ code: "EMAIL_SEND_FAILED" }, 502)
  }

  if (outcome.status === "UNAVAILABLE") return json({ code: "CUSTOMER_GMAIL_UNAVAILABLE" }, 409)
  if (outcome.status !== "SENT") return json({ code: "EMAIL_SEND_FAILED" }, 502)

  // Best effort: the mail is out; a failed audit row must not turn that into an error.
  try {
    await recordAuditEvent(supabase, {
      actorId: user.id,
      action: "letter.sent",
      metadata: {
        entityType: "outgoing_letter",
        summary: "Letter sent from the user's Gmail",
        recipient: redactRecipient(recipient.to),
        attachmentBytes: attachment?.bytes.byteLength ?? 0,
        providerMessageId: outcome.providerMessageId,
      },
    })
  } catch {
    console.error("[letters/send] audit_failed")
  }

  // The conversation remembers that this one went out, so reopening it does not offer to send it again.
  const givenCase = text(form.get("caseId"))
  const givenSource = text(form.get("sourceId"))
  const caseId = answers?.case.id ?? givenCase
  // A letter with no message behind it is noted too when an answer is awaited: that is what a follow-up counts from.
  const sourceId = UUID_PATTERN.test(givenSource) && caseId === givenCase ? givenSource : answers ? letterRequestId(answers.case.id, recipient.to, subject, body) : ""
  if (UUID_PATTERN.test(caseId) && sourceId) {
    try {
      const engine = await createCaseEngine()
      const owned = engine.repository ? await engine.repository.getMine(caseId) : null
      if (engine.repository && owned?.data) {
        const locale = owned.data.conversationLocale
        const line = `${locale === "de" ? "Gesendet an" : "Изпратено до"} ${recipient.to}`
        // A conversation opened by this letter would otherwise be empty.
        if (answers?.created) await engine.repository.addMessage(caseId, { role: "assistant", locale, content: `${line}\n\n${subject}\n\n${body}`.slice(0, 29_000), idempotencyKey: `${MAIL_SENT_TEXT_KEY}${sourceId}` })
        const noted = await engine.repository.addMessage(caseId, { role: "assistant", locale, content: line, idempotencyKey: `${SENT_MESSAGE_KEY}${sourceId}` })
        if (noted.error) console.error("[letters/send] sent_note_failed")
      }
    } catch {
      console.error("[letters/send] sent_note_failed")
    }
  }

  return json({ status: "sent", providerMessageId: outcome.providerMessageId, ...(answers ? { replyCaseId: answers.case.id } : {}) }, 200)
}
