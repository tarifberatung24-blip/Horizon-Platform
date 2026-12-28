import { NextResponse } from "next/server"
import { createCaseEngine } from "@/lib/horizon/case"
import { PHONE_SOUNDS } from "@/lib/horizon/phone/agent-client"
import { PHONE_REQUESTED } from "@/lib/horizon/phone/job"
import { playRecording } from "@/lib/horizon/phone/recordings"
import { UUID_PATTERN } from "@/lib/letters/explanation"
import { checkRateLimit } from "@/lib/rate-limit"
import { createClient } from "@/lib/supabase/server"

export const runtime = "nodejs"

/**
 * GET — the sound of one of the caller's own calls: as it was, or with `?sound=retold`
 * in the caller's own language. It exists only when the office agreed to the recording.
 * It is read from the caller's account, or from the phone agent until it is stored there.
 * A call of someone else's case answers like a missing one.
 */
export async function GET(request: Request, { params }: { params: Promise<{ id: string; callId: string }> }) {
  const { id, callId } = await params
  const sound = PHONE_SOUNDS.find((name) => name === (new URL(request.url).searchParams.get("sound") ?? "original"))
  if (!sound || !UUID_PATTERN.test(id) || !UUID_PATTERN.test(callId)) return NextResponse.json({ code: "INVALID_REQUEST" }, { status: 400 })
  const engine = await createCaseEngine()
  if (!engine.repository || !engine.userId) return NextResponse.json({ code: "AUTHENTICATION_REQUIRED" }, { status: 401 })
  // A player asks for one recording in many small parts.
  const rate = checkRateLimit(`phone:recording:user:${engine.userId}`, { limit: 600, windowMs: 10 * 60_000 })
  if (!rate.allowed) return NextResponse.json({ code: "RATE_LIMITED" }, { status: 429, headers: { "Retry-After": String(rate.retryAfter) } })

  const owned = await engine.repository.getMine(id)
  const audit = owned.data ? await engine.repository.listAudit(id) : null
  if (!audit?.data?.some((event) => event.action === PHONE_REQUESTED && event.metadata.callId === callId)) return NextResponse.json({ code: "NOT_FOUND" }, { status: 404 })
  const answer = await playRecording(await createClient(), engine.userId, callId, sound, request.headers.get("range"))
  if (answer === "missing") return NextResponse.json({ code: "NOT_FOUND" }, { status: 404 })
  if (answer === "unreachable") return NextResponse.json({ code: "PHONE_UNREACHABLE" }, { status: 502 })
  return answer
}
