import "server-only"

import { OVH_ENDPOINT, OVH_MODEL } from "@/lib/letters/explainer-ai"
import { cvPolishPrompt, type CvData } from "./cv"

/**
 * Polishes a CV with the EU-hosted OVHcloud AI Endpoints model, only after the person
 * agreed in the screen (the route refuses without `consent`). No Groq, no other
 * provider, no fallback: if OVH is not configured or fails, the caller offers the
 * plain template CV. The CV text is never logged and never put into an error.
 */
export function cvAiConfigured(env: Record<string, string | undefined> = process.env): boolean {
  return Boolean(env.OVH_AI_ENDPOINTS_ACCESS_TOKEN?.trim())
}

const CUT = { short: 120, text: 600 }
const cut = (value: unknown, max: number, fallback: string) =>
  typeof value === "string" && value.trim() ? value.trim().slice(0, max) : fallback

/** The JSON object in the model's answer, also when it is wrapped in a code fence or has text around it. */
function extractJson(content: string): unknown {
  const start = content.indexOf("{")
  const end = content.lastIndexOf("}")
  if (start < 0 || end <= start) return null
  return JSON.parse(content.slice(start, end + 1))
}

/**
 * Takes only the wording from the AI and keeps every fact from the input. A missing or oddly shaped
 * field falls back to what the person typed, so a small slip in the answer does not lose the whole CV.
 */
function mergeAnswer(cv: CvData, raw: unknown): CvData | null {
  if (!raw || typeof raw !== "object") return null
  const out = raw as { goal?: unknown; extra?: unknown; jobs?: unknown; schools?: unknown }
  if (typeof out.goal !== "string" && !Array.isArray(out.jobs)) return null
  const jobs = Array.isArray(out.jobs) ? (out.jobs as Array<{ role?: unknown; tasks?: unknown }>) : []
  const schools = Array.isArray(out.schools) ? (out.schools as Array<{ degree?: unknown }>) : []
  return {
    ...cv,
    goal: cut(out.goal, CUT.short, cv.goal),
    extra: cut(out.extra, CUT.text, cv.extra),
    jobs: cv.jobs.map((job, i) => ({ ...job, role: cut(jobs[i]?.role, CUT.short, job.role), tasks: cut(jobs[i]?.tasks, CUT.text, job.tasks) })),
    schools: cv.schools.map((school, i) => ({ ...school, degree: cut(schools[i]?.degree, CUT.short, school.degree) })),
  }
}

/**
 * One request (no second try: the model thinks for a while and a retry would run past the time limit).
 * Bulgarian that is left over is handled in code by `cvToText`, not by asking the AI again.
 */
export async function polishCvWithAi(cv: CvData): Promise<CvData | null> {
  if (!cvAiConfigured()) return null
  const response = await fetch(OVH_ENDPOINT, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${process.env.OVH_AI_ENDPOINTS_ACCESS_TOKEN}` },
    body: JSON.stringify({
      model: OVH_MODEL,
      temperature: 0.2,
      max_tokens: 8000,
      response_format: { type: "json_object" },
      messages: [
        { role: "system", content: cvPolishPrompt() },
        { role: "user", content: JSON.stringify(cv) },
      ],
    }),
    signal: AbortSignal.timeout(100_000),
    cache: "no-store",
  })
  if (!response.ok) throw new Error(`AI_FAILED_${response.status}`)
  const data: unknown = await response.json()
  const content = (data as { choices?: Array<{ message?: { content?: unknown } }> })?.choices?.[0]?.message?.content
  if (typeof content !== "string") return null
  try {
    return mergeAnswer(cv, extractJson(content))
  } catch {
    return null
  }
}
