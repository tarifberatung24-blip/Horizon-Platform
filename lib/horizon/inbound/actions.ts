"use server"

import { z } from "zod"
import { createCaseEngine } from "@/lib/horizon/case"
import { MAIL_VOLLMACHT } from "@/lib/horizon/vollmacht/case-draft"
import { berlinTime } from "@/lib/horizon/phone/report"
import { checkRateLimit } from "@/lib/rate-limit"
import { MAIL_READ_KEY, MAIL_REPLY_KEY, parseReading, parseReply, type ReplyReading } from "./message"
import { readReply } from "./read"

const target = z.object({ caseId: z.string().uuid(), messageId: z.string().uuid(), locale: z.enum(["bg", "de"]) })

/**
 * Reads one of the caller's own office answers, once: the reading is kept as a case message.
 * An appointment the office confirmed becomes a reminder, and a wish for a Vollmacht opens
 * the same card as after a call. Nothing is sent to the office.
 */
export async function explainOfficeReply(input: z.input<typeof target>): Promise<ReplyReading | null> {
  const parsed = target.safeParse(input)
  if (!parsed.success) return null
  const { caseId, messageId, locale } = parsed.data
  const { repository, userId } = await createCaseEngine()
  if (!repository || !userId) return null
  const messages = (await repository.listMessages(caseId)).data ?? []
  const message = messages.find((item) => item.id === messageId && item.idempotencyKey?.startsWith(MAIL_REPLY_KEY))
  if (!message) return null
  const key = `${MAIL_READ_KEY}${messageId}`
  const stored = messages.find((item) => item.idempotencyKey === key)
  const known = stored ? parseReading(stored.content) : null
  if (known) return known
  if (!checkRateLimit(`mail-read:${userId}`, { limit: 20, windowMs: 60 * 60_000 }).allowed) return null

  const reply = parseReply(message.content)
  let reading: ReplyReading | null = null
  try {
    reading = await readReply(reply, locale)
  } catch {
    console.error(JSON.stringify({ source: "mail-read", code: "AI_FAILED" }))
  }
  if (!reading) return null
  const saved = await repository.addMessage(caseId, { role: "assistant", locale, content: JSON.stringify(reading), idempotencyKey: key })
  if (saved.error) return reading
  if (reading.appointment) await repository.createTask(caseId, { type: "reminder", dueAt: berlinTime(reading.appointment.date, reading.appointment.time) })
  if (reading.vollmachtRequired) {
    await repository.appendAudit(caseId, MAIL_VOLLMACHT, { callId: messageId, callee: reply.name, vollmacht: { required: true, email: reply.email, reason: "" } }, { idempotencyKey: `mail-vollmacht:${messageId}` })
  }
  return reading
}
