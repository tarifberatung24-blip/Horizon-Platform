import { NextResponse } from "next/server"
import { z } from "zod"

import { createClient } from "@/lib/supabase/server"
import { checkRateLimit } from "@/lib/rate-limit"
import { cvSchema } from "@/lib/jobs/cv"
import { commitFreeDailyAiTask, peekFreeDailyAiTask, DAILY_LIMIT_CODE } from "@/lib/commercial/free-daily-ai"
import { cvAiConfigured, polishCvWithAi } from "@/lib/jobs/cv-ai"

export const runtime = "nodejs"
export const maxDuration = 120

const bodySchema = z.object({ cv: cvSchema, consent: z.literal(true) }).strict()

/**
 * POST /api/horizon/jobs/cv — improves the wording of a CV with the EU-hosted AI.
 * Needs a signed-in user and `consent: true` (the checkbox in the screen). The CV is
 * not stored. Answers `{ cv }` with the improved CV, or `{ code }` so the screen can
 * fall back to the plain template.
 */
export async function POST(request: Request) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ code: "AUTHENTICATION_REQUIRED" }, { status: 401 })

  const parsed = bodySchema.safeParse(await request.json().catch(() => null))
  if (!parsed.success) return NextResponse.json({ code: "INVALID_REQUEST" }, { status: 400 })

  const rate = checkRateLimit(`jobs:cv:${user.id}`, { limit: 6, windowMs: 60 * 60_000 })
  if (!rate.allowed) return NextResponse.json({ code: "RATE_LIMITED", retryAfter: rate.retryAfter }, { status: 429 })

  if (!cvAiConfigured()) return NextResponse.json({ code: "AI_NOT_CONFIGURED" }, { status: 503 })
  // One whole CV = one free AI task a day; it is counted only after a good answer.
  const free = await peekFreeDailyAiTask(user, "cv")
  if (!free.allowed) return NextResponse.json({ code: DAILY_LIMIT_CODE, retryAfter: free.retryAfter, limit: free.limit }, { status: 429, headers: { "Retry-After": String(free.retryAfter) } })
  try {
    const cv = await polishCvWithAi(parsed.data.cv)
    if (!cv) return NextResponse.json({ code: "AI_INVALID_ANSWER" }, { status: 502 })
    await commitFreeDailyAiTask(user, "cv")
    return NextResponse.json({ cv }, { headers: { "Cache-Control": "no-store" } })
  } catch {
    return NextResponse.json({ code: "AI_UNAVAILABLE" }, { status: 502 })
  }
}
