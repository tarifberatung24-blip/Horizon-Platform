/**
 * Chat-first dashboard — the conversation of one case, rebuilt for the screen.
 *
 * On a reload (or when a case is opened with `?case=<id>`) the chat starts from
 * what is stored: the case's messages, in order, and the runs that are still
 * something the user can act on. Pure, so a test drives it with plain rows.
 *
 * - A user message is a user bubble; an assistant message (the answer a run
 *   stored) is an assistant bubble. Ids match the live screen (`answer-<messageId>`,
 *   `run-<runId>`), so a later refresh adds nothing twice.
 * - An e-mail written here and an explained letter come back as their card (recipient,
 *   text, send button), signed with the name; one that was sent says so.
 * - A run that is waiting, working, failed or stopped keeps its card, so its
 *   approve/refresh state survives the reload. A completed run is not repeated:
 *   its answer is already in the conversation. A cancelled one is dropped.
 */

import { finishLetter } from "@/lib/letters/letter-details"
import type { StoredLetterExplanation } from "@/lib/letters/explanation"
import { requestRecipient } from "./email-intent"
import { phoneReportView, type PendingCall } from "@/lib/horizon/phone/job"
import type { OfferedTime } from "@/lib/horizon/phone/report"
import { FOLLOW_UP_DAYS, MAIL_READ_KEY, MAIL_REPLY_KEY, MAIL_SENT_TEXT_KEY, parseReading, parseReply } from "@/lib/horizon/inbound/message"
import { CHAT_CARD_KEY, parseChatCard } from "./chat-card"
import type { RoutedDocumentData } from "./document-router"
import type { DocumentKind } from "./document-kind"
import type { ChatItem } from "./state"
import { EMAIL_MESSAGE_KEY, LETTER_MESSAGE_KEY, SENT_MESSAGE_KEY, parseStoredEmail } from "./stored-email"

export type HistoryMessage = { id: string; role: "user" | "assistant"; content: string; createdAt: string; idempotencyKey?: string | null }
export type HistoryRun = { id: string; caseId: string | null; status: string; createdAt: string }

/** One explained letter of the conversation, read again with the caller's session. */
export type HistoryLetter = { filename: string; result: StoredLetterExplanation; suggestedRecipient: string | null }

const HIDDEN_RUN_STATUSES: readonly string[] = ["completed", "cancelled"]

export function buildChatHistory(input: { caseId: string; messages: readonly HistoryMessage[]; runs: readonly HistoryRun[]; signerName?: string | null; letters?: ReadonlyMap<string, HistoryLetter>; pendingCalls?: readonly PendingCall[]; openOffers?: ReadonlyMap<string, OfferedTime[]>; /** Set only where answers come back by mail: without that nobody knows whether one came. */ followUps?: boolean; now?: Date }): ChatItem[] {
  const entries: Array<{ at: number; order: number; item: ChatItem }> = []
  // What was sent, and the address it really went to.
  const sent = new Map(input.messages.flatMap((message) => (message.idempotencyKey?.startsWith(SENT_MESSAGE_KEY) ? [[message.idempotencyKey.slice(SENT_MESSAGE_KEY.length), requestRecipient(message.content)] as const] : [])))
  const shownLetters = new Set<string>()
  const readings = new Map(input.messages.flatMap((message) => (message.idempotencyKey?.startsWith(MAIL_READ_KEY) ? [[message.idempotencyKey.slice(MAIL_READ_KEY.length), parseReading(message.content)] as const] : [])))
  let request = ""
  input.messages.forEach((message, index) => {
    if (message.idempotencyKey?.startsWith(CHAT_CARD_KEY)) {
      const stored = parseChatCard(message.content)
      if (!stored) return
      const item: ChatItem =
        stored.kind === "user"
          ? { id: `msg-${message.id}`, kind: "user", text: stored.text }
          : stored.kind === "service"
            ? { id: stored.id, kind: "service", service: stored.service, search: stored.search, restored: true }
            : { id: `document-${stored.documentId}`, kind: "document", filename: stored.filename, documentId: stored.documentId, phase: "ready", documentKind: stored.documentKind as DocumentKind | null, result: stored.result as unknown as RoutedDocumentData, failure: null, uploadCode: null }
      if (!entries.some((entry) => entry.item.id === item.id)) entries.push({ at: Date.parse(message.createdAt) || 0, order: index, item })
      return
    }
    const key = message.role === "assistant" ? message.idempotencyKey ?? "" : ""
    if (key.startsWith(SENT_MESSAGE_KEY) || key.startsWith(MAIL_READ_KEY)) return
    if (message.role === "user") request = message.content
    const card = (item: ChatItem) => entries.push({ at: Date.parse(message.createdAt) || 0, order: index, item })
    if (key.startsWith(EMAIL_MESSAGE_KEY)) {
      const email = parseStoredEmail(message.content)
      const sign = (text: string) => (text ? finishLetter(text, input.signerName ?? null) : "")
      card({
        id: `email-${message.id}`,
        kind: "email",
        phase: "ready",
        to: sent.get(message.id) ?? requestRecipient(request),
        letter: { subject: email.subject, german: sign(email.german), bulgarian: sign(email.bulgarian) },
        failure: null,
        sourceId: message.id,
        sent: sent.has(message.id),
      })
      return
    }
    if (key.startsWith(MAIL_REPLY_KEY)) {
      card({ id: `reply-${message.id}`, kind: "reply", caseId: input.caseId, messageId: message.id, reply: parseReply(message.content), reading: readings.get(message.id) ?? null, sent: sent.has(message.id) })
      return
    }
    // The text of a letter that opened this conversation reads like any answer.
    if (key.startsWith(MAIL_SENT_TEXT_KEY)) {
      card({ id: `answer-${message.id}`, kind: "assistant", text: message.content })
      return
    }
    const report = message.role === "assistant" ? phoneReportView(message, input.openOffers) : null
    if (report) {
      card({ id: `phone-${report.callId}`, kind: "phone", card: { step: "done", caseId: input.caseId, report } })
      return
    }
    const documentId = LETTER_MESSAGE_KEY.exec(key)?.[1]
    const letter = documentId ? input.letters?.get(documentId) : undefined
    if (documentId && letter) {
      if (shownLetters.has(documentId)) return
      shownLetters.add(documentId)
      card({ id: `letter-${documentId}`, kind: "letter", documentId, phase: "ready", failure: null, uploadCode: null, sent: sent.has(documentId), ...letter, suggestedRecipient: sent.get(documentId) ?? letter.suggestedRecipient })
      return
    }
    entries.push({
      at: Date.parse(message.createdAt) || 0,
      order: index,
      item:
        message.role === "assistant"
          ? { id: `answer-${message.id}`, kind: "assistant", text: message.content }
          : { id: `msg-${message.id}`, kind: "user", text: message.content },
    })
  })
  input.runs.forEach((run, index) => {
    if (HIDDEN_RUN_STATUSES.includes(run.status)) return
    entries.push({
      at: Date.parse(run.createdAt) || 0,
      // A run is created right after the message that asked for it: on a tie it follows it.
      order: input.messages.length + index,
      item: { id: `run-${run.id}`, kind: "run", runId: run.id, caseId: input.caseId, status: run.status, busy: false },
    })
  })
  // The last letter that went out, when nothing came back for a week: offer to ask again.
  const last = input.messages.filter((message) => message.role === "assistant" && (message.idempotencyKey?.startsWith(SENT_MESSAGE_KEY) || message.idempotencyKey?.startsWith(MAIL_REPLY_KEY))).at(-1)
  if (input.followUps && last?.idempotencyKey?.startsWith(SENT_MESSAGE_KEY)) {
    const to = requestRecipient(last.content)
    const age = (input.now ?? new Date()).getTime() - (Date.parse(last.createdAt) || Number.POSITIVE_INFINITY)
    if (to && age >= FOLLOW_UP_DAYS * 24 * 60 * 60_000) entries.push({ at: Number.MAX_SAFE_INTEGER, order: 0, item: { id: `followup-${last.id}`, kind: "followup", caseId: input.caseId, sourceId: last.id, to, sentOn: new Date(last.createdAt).toLocaleDateString("sv-SE", { timeZone: "Europe/Berlin" }) } })
  }
  const items: ChatItem[] = (input.pendingCalls ?? []).map((call) => ({ id: `phone-${call.callId}`, kind: "phone", card: { step: "calling", caseId: input.caseId, call } }))
  return [...entries.sort((a, b) => a.at - b.at || a.order - b.order).map((entry) => entry.item), ...items]
}
