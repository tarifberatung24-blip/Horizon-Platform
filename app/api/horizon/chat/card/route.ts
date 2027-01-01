import { NextResponse } from "next/server"
import { z } from "zod"

import { CHAT_CARD_KEY, chatCardSchema } from "@/lib/chat/chat-card"
import { chatCaseTitle } from "@/lib/chat/turn"
import { createCaseEngine } from "@/lib/horizon/case"
import { checkRateLimit } from "@/lib/rate-limit"

export const runtime = "nodejs"

const requestSchema = z
  .object({
    caseId: z.string().trim().uuid().optional(),
    locale: z.enum(["bg", "de"]).optional(),
    /** Title of a conversation this card opens. */
    title: z.string().trim().min(1).max(200),
    card: chatCardSchema,
  })
  .strict()

/**
 * POST /api/horizon/chat/card — keeps what the chat shows and no other route stores
 * (see `lib/chat/chat-card`), in the caller's own case; a new one when none is given.
 * No model is called. Repeating the same card stores it once.
 */
export async function POST(request: Request) {
  const engine = await createCaseEngine()
  if (!engine.userId || !engine.repository) return NextResponse.json({ code: "AUTHENTICATION_REQUIRED" }, { status: 401 })

  const rate = checkRateLimit(`chat:card:user:${engine.userId}`, { limit: 60, windowMs: 10 * 60_000 })
  if (!rate.allowed) return NextResponse.json({ code: "RATE_LIMITED" }, { status: 429, headers: { "Retry-After": String(rate.retryAfter) } })

  const parsed = requestSchema.safeParse(await request.json().catch(() => null))
  if (!parsed.success) return NextResponse.json({ code: "INVALID_CHAT_REQUEST" }, { status: 400 })
  const { card, title } = parsed.data
  const locale = parsed.data.locale ?? "bg"
  const content = JSON.stringify(card)
  if (content.length > 30_000) return NextResponse.json({ code: "INVALID_CHAT_REQUEST" }, { status: 400 })

  let caseId: string
  if (parsed.data.caseId) {
    const owned = await engine.repository.getMine(parsed.data.caseId)
    if (owned.error || !owned.data) return NextResponse.json({ code: "CASE_NOT_FOUND" }, { status: 404 })
    caseId = owned.data.id
  } else {
    const created = await engine.repository.createCase({ title: chatCaseTitle(title), module: "general", intent: "explanation", uiLocale: locale, conversationLocale: locale })
    if (created.error || !created.data) return NextResponse.json({ code: "CASE_UNAVAILABLE" }, { status: 502 })
    caseId = created.data.id
  }

  const stored = await engine.repository.addMessage(caseId, {
    role: card.kind === "user" ? "user" : "assistant",
    locale,
    content,
    idempotencyKey: `${CHAT_CARD_KEY}${caseId}:${card.id}`,
  })
  if (stored.error) return NextResponse.json({ code: "CASE_UNAVAILABLE", caseId }, { status: 502 })
  return NextResponse.json({ caseId }, { status: 201, headers: { "Cache-Control": "no-store" } })
}
