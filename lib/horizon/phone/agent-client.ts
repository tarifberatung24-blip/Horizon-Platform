import "server-only"
import { gateEnabled } from "@/lib/build-mode"
import { phoneReportSchema, type PhoneReport } from "./report"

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

export const isPhoneAvailable = () => settings() !== null

export type PhoneJob = {
  id: string
  number: string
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

export type StartResult = "started" | "number_not_allowed" | "rejected" | "unreachable"

/** Sending the same id again never rings twice, so an unclear answer may be retried. */
export async function sendPhoneJob(job: PhoneJob): Promise<StartResult> {
  const response = await request("/calls", { method: "POST", body: JSON.stringify(job) })
  if (!response || response.status >= 500 || response.status === 401) return "unreachable"
  if (response.ok) return "started"
  return response.status === 403 ? "number_not_allowed" : "rejected"
}

export type CallState = { state: "waiting" | "calling" | "failed" | "unknown" } | { state: "done"; report: PhoneReport } | { state: "unreachable" }

export async function readPhoneCall(callId: string): Promise<CallState> {
  const response = await request(`/calls/${callId}`)
  if (response?.status === 404) return { state: "unknown" }
  if (!response?.ok) return { state: "unreachable" }
  const body = (await response.json().catch(() => null)) as { state?: unknown; report?: unknown } | null
  if (body?.state === "waiting" || body?.state === "calling" || body?.state === "failed") return { state: body.state }
  const report = phoneReportSchema.safeParse(body?.report)
  return body?.state === "done" && report.success ? { state: "done", report: report.data } : { state: "failed" }
}

export const readPhoneRecording = (callId: string) => request(`/calls/${callId}/recording`, {}, 30_000)
