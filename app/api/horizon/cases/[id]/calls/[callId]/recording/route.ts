import { NextResponse } from "next/server"
import { createCaseEngine } from "@/lib/horizon/case"
import { isPhoneAvailable, readPhoneRecording } from "@/lib/horizon/phone/agent-client"
import { PHONE_REQUESTED } from "@/lib/horizon/phone/job"
import { UUID_PATTERN } from "@/lib/letters/explanation"
import { checkRateLimit } from "@/lib/rate-limit"

export const runtime = "nodejs"

/**
 * GET — the recording of one of the caller's own calls. It exists only when the office
 * agreed to it, and it stays with the phone agent; Horizon only passes it through.
 * A call of someone else's case answers like a missing one.
 */
export async function GET(_request: Request, { params }: { params: Promise<{ id: string; callId: string }> }) {
  const { id, callId } = await params
  if (!UUID_PATTERN.test(id) || !UUID_PATTERN.test(callId)) return NextResponse.json({ code: "INVALID_REQUEST" }, { status: 400 })
  const engine = await createCaseEngine()
  if (!engine.repository || !engine.userId) return NextResponse.json({ code: "AUTHENTICATION_REQUIRED" }, { status: 401 })
  if (!isPhoneAvailable()) return NextResponse.json({ code: "PHONE_NOT_CONFIGURED" }, { status: 503 })
  const rate = checkRateLimit(`phone:recording:user:${engine.userId}`, { limit: 60, windowMs: 10 * 60_000 })
  if (!rate.allowed) return NextResponse.json({ code: "RATE_LIMITED" }, { status: 429, headers: { "Retry-After": String(rate.retryAfter) } })

  const owned = await engine.repository.getMine(id)
  const audit = owned.data ? await engine.repository.listAudit(id) : null
  const requested = audit?.data?.some((event) => event.action === PHONE_REQUESTED && event.metadata.callId === callId)
  const recording = requested ? await readPhoneRecording(callId) : null
  if (requested && !recording) return NextResponse.json({ code: "PHONE_UNREACHABLE" }, { status: 502 })
  if (!recording?.ok) return NextResponse.json({ code: "NOT_FOUND" }, { status: 404 })
  return new Response(recording.body, { headers: { "Content-Type": "audio/wav", "Cache-Control": "private, no-store" } })
}
