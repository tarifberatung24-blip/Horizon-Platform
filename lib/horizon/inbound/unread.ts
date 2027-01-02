/** The caller's own office answers that have not been opened (read with their session, RLS). */
import type { CaseEngineRepository } from "@/lib/horizon/case"
import { MAIL_READ_KEY, MAIL_REPLY_KEY, parseReply } from "./message"

export type UnreadReply = { messageId: string; caseId: string; name: string; at: string }

/** An answer counts as opened once the chat has explained it, which it does when it shows it. */
export async function listUnreadReplies(repository: Pick<CaseEngineRepository, "listMyMessagesByKey">): Promise<UnreadReply[]> {
  const [answers, readings] = await Promise.all([repository.listMyMessagesByKey(MAIL_REPLY_KEY, 30), repository.listMyMessagesByKey(MAIL_READ_KEY, 100)])
  // Without the readings every old answer would look new.
  if (answers.error || readings.error) return []
  const read = new Set((readings.data ?? []).map((message) => message.idempotencyKey))
  return (answers.data ?? [])
    .filter((message) => !read.has(`${MAIL_READ_KEY}${message.id}`))
    .map((message) => {
      const reply = parseReply(message.content)
      return { messageId: message.id, caseId: message.caseId, name: reply.name || reply.email, at: message.createdAt }
    })
}
