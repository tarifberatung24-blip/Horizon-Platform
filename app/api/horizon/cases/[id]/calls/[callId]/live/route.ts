import { NextResponse } from "next/server"
import { createCaseEngine } from "@/lib/horizon/case"
import { readPhoneLive } from "@/lib/horizon/phone/agent-client"
import { isOpenCall } from "@/lib/horizon/phone/service"
import { UUID_PATTERN } from "@/lib/letters/explanation"
import { checkRateLimit } from "@/lib/rate-limit"

export const runtime = "nodejs"

const REFUSALS = { not_yet: ["NOT_YET", 202], refused: ["REFUSED", 403], missing: ["NOT_FOUND", 404], unreachable: ["PHONE_UNREACHABLE", 502] } as const

/**
 * GET — what is being said right now in one of the caller's own calls, since frame `?from=`.
 * 16-bit sound at 8000 Hz; `X-Next-Frame` is where to go on. Only for the caller, only while the
 * call runs, and only after the office agreed: 202 before that, 403 after a "no". Nothing is stored here.
 */
export async function GET(request: Request, { params }: { params: Promise<{ id: string; callId: string }> }) {
  const { id, callId } = await params
  const from = new URL(request.url).searchParams.get("from")
  if (!UUID_PATTERN.test(id) || !UUID_PATTERN.test(callId) || (from !== null && !/^\d{1,7}$/.test(from))) return NextResponse.json({ code: "INVALID_REQUEST" }, { status: 400 })
  const engine = await createCaseEngine()
  if (!engine.repository || !engine.userId) return NextResponse.json({ code: "AUTHENTICATION_REQUIRED" }, { status: 401 })
  // A listener asks about once a second.
  const rate = checkRateLimit(`phone:live:user:${engine.userId}`, { limit: 1500, windowMs: 10 * 60_000 })
  if (!rate.allowed) return NextResponse.json({ code: "RATE_LIMITED" }, { status: 429, headers: { "Retry-After": String(rate.retryAfter) } })

  const owned = await engine.repository.getMine(id)
  if (!owned.data || !(await isOpenCall(engine.repository, id, callId))) return NextResponse.json({ code: "NOT_FOUND" }, { status: 404 })
  const live = await readPhoneLive(callId, from === null ? null : Number(from))
  if (typeof live === "string") return NextResponse.json({ code: REFUSALS[live][0] }, { status: REFUSALS[live][1] })
  return new Response(live.sound, { headers: { "Content-Type": "application/octet-stream", "X-Next-Frame": live.next, "Cache-Control": "private, no-store" } })
}
