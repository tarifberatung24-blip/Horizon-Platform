import "server-only"
import { gateEnabled } from "@/lib/build-mode"
import { phoneReportSchema, type OfferedTime, type PhoneReport } from "./report"

/**
 * The phone consultant is its own service (`services/phone-agent`). Without its address
 * and token, or with the data-protection gate closed (production default), Horizon has
 * no phone consultant and says so.
 */
function settings() {
  const url = process.env.PHONE_AGENT_URL?.replace(/\/+$/, "")
  const token = process.env.PHONE_AGENT_TOKEN
  return url && token && gateEnabled(process.env.HORIZON_PHONE_CALLS_ENABLED) ? { url, token } : null
}

/** How long one look at a call may take before Horizon gives up on it. */
export function readTimeoutMs(): number {
  const configured = Number(process.env.PHONE_AGENT_READ_TIMEOUT_MS)
  return Number.isFinite(configured) && configured > 0 ? configured : 5_000
}

export const isPhoneAvailable = () => settings() !== null

export type PhoneJob = {
  id: string
  /** Left out when the call `follows` an earlier one: the agent still has that number, Horizon does not. */
  number?: string
  follows?: string
  /** The one time the person chose. Without it the agent agrees to none and brings the offers back. */
  confirm?: OfferedTime
  client: string
  callee: string
  task: string
  context: string
  callLanguage: string
  reportLanguage: string
}

async function request(path: string, init: RequestInit = {}, timeoutMs = 10_000): Promise<Response | null> {
  const agent = settings()
  if (!agent) return null
  try {
    return await fetch(`${agent.url}${path}`, {
      ...init,
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${agent.token}` },
      signal: AbortSignal.timeout(timeoutMs),
      cache: "no-store",
    })
  } catch {
    return null
  }
}

export type StartResult = "started" | "number_not_allowed" | "rejected" | "line_busy" | "unreachable"

/** Sending the same id again never rings twice, so an unclear answer may be retried. */
export async function sendPhoneJob(job: PhoneJob): Promise<StartResult> {
  const response = await request("/calls", { method: "POST", body: JSON.stringify(job) })
  if (!response || response.status >= 500 || response.status === 401) return "unreachable"
  if (response.ok) return "started"
  if (response.status === 429) return "line_busy"
  return response.status === 403 ? "number_not_allowed" : "rejected"
}

export type CallState = { state: "waiting" | "calling" | "failed" | "unknown" } | { state: "done"; report: PhoneReport } | { state: "unreachable" }

export async function readPhoneCall(callId: string): Promise<CallState> {
  const response = await request(`/calls/${callId}`, {}, readTimeoutMs())
  if (response?.status === 404) return { state: "unknown" }
  if (!response?.ok) return { state: "unreachable" }
  const body = (await response.json().catch(() => null)) as { state?: unknown; report?: unknown } | null
  if (body?.state === "waiting" || body?.state === "calling" || body?.state === "failed") return { state: body.state }
  const report = phoneReportSchema.safeParse(body?.report)
  return body?.state === "done" && report.success ? { state: "done", report: report.data } : { state: "failed" }
}

/** The agent says goodbye and hangs up, or does not ring at all. The report then comes as for any call. */
export const cancelPhoneJob = async (callId: string) => Boolean((await request(`/calls/${callId}/cancel`, { method: "POST" }))?.ok)

/** The office's talk as it was (`original`), or retold in the person's language (`retold`). */
export const PHONE_SOUNDS = ["original", "retold"] as const
export type PhoneSound = (typeof PHONE_SOUNDS)[number]

export async function readPhoneSound(callId: string, sound: PhoneSound): Promise<ArrayBuffer | "missing" | "unreachable"> {
  const response = await request(`/calls/${callId}/${sound === "original" ? "recording" : "retold"}`, {}, 60_000)
  if (response?.status === 404) return "missing"
  if (!response?.ok) return "unreachable"
  return response.arrayBuffer().catch(() => "unreachable" as const)
}

/** The talk while it goes on. `not_yet`: the office has not agreed so far. */
export async function readPhoneLive(callId: string, from: number | null): Promise<{ sound: ArrayBuffer; next: string } | "not_yet" | "refused" | "missing" | "unreachable"> {
  const response = await request(`/calls/${callId}/live${from === null ? "" : `?from=${from}`}`)
  if (response?.status === 202) return "not_yet"
  if (response?.status === 403) return "refused"
  if (response?.status === 404) return "missing"
  const next = response?.headers.get("x-next-frame")
  const sound = response?.ok && next ? await response.arrayBuffer().catch(() => null) : null
  return sound && next ? { sound, next } : "unreachable"
}

/** Horizon has stored it: the agent keeps no sound of the call any more. */
export const forgetPhoneSound = async (callId: string) => void (await request(`/calls/${callId}/sound`, { method: "DELETE" }))
