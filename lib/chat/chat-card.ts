/**
 * What the chat shows but no route stores: what was typed to open a service, the service
 * card itself and the result of a document that is not a letter. Each is kept as a case
 * message with this key, so a conversation reopens complete. These rows are for the
 * screen only; `listMessages` leaves them out, so no model ever gets them.
 */
import { z } from "zod"

import { CHAT_SERVICES } from "./service-intent"

export const CHAT_CARD_KEY = "chat-card:"

/** A row saying the person removed the conversation from their list. Nothing is deleted; newer activity lists it again. */
export const CHAT_HIDDEN_KEY = "chat-hidden:"

const id = z.string().regex(/^[\w\p{L} .:-]{1,120}$/u)

export const chatCardSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("user"), id, text: z.string().trim().min(1).max(20_000) }),
  z.object({ kind: z.literal("service"), id, service: z.enum(CHAT_SERVICES), search: z.object({ what: z.string().max(200), where: z.string().max(200) }).optional() }),
  z.object({
    kind: z.literal("document"),
    id,
    filename: z.string().min(1).max(300),
    documentId: z.string().uuid(),
    documentKind: z.string().max(40).nullable(),
    result: z.object({ type: z.enum(["contract", "schufa", "fill", "form"]) }).passthrough(),
  }),
])

export type ChatCard = z.infer<typeof chatCardSchema>

export function parseChatCard(content: string): ChatCard | null {
  try {
    return chatCardSchema.safeParse(JSON.parse(content)).data ?? null
  } catch {
    return null
  }
}
