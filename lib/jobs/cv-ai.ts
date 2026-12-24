import "server-only"

import { OVH_ENDPOINT, OVH_MODEL } from "@/lib/letters/explainer-ai"
import { cvAiAnswerSchema, cvPolishPrompt, type CvData } from "./cv"

/**
 * Polishes a CV with the EU-hosted OVHcloud AI Endpoints model, only after the person
 * agreed in the screen (the route refuses without `consent`). No Groq, no other
 * provider, no fallback: if OVH is not configured or fails, the caller offers the
 * plain template CV. The CV text is never logged and never put into an error.
 */
export function cvAiConfigured(env: Record<string, string | undefined> = process.env): boolean {
  return Boolean(env.OVH_AI_ENDPOINTS_ACCESS_TOKEN?.trim())
}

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
    signal: AbortSignal.timeout(120_000),
    cache: "no-store",
  })
  if (!response.ok) throw new Error(`AI_FAILED_${response.status}`)
  const data: unknown = await response.json()
  const content = (data as { choices?: Array<{ message?: { content?: unknown } }> })?.choices?.[0]?.message?.content
  if (typeof content !== "string") return null
  try {
    const parsed = cvAiAnswerSchema.safeParse(JSON.parse(content))
    if (!parsed.success) return null
    const out = parsed.data
    // Facts stay the person's: contact data and counts of entries are taken from the input.
    return {
      ...out,
      name: cv.name,
      city: cv.city,
      phone: cv.phone,
      email: cv.email,
      jobs: cv.jobs.map((job, i) => ({ ...job, role: out.jobs[i]?.role || job.role, tasks: out.jobs[i]?.tasks || job.tasks })),
      schools: cv.schools,
      languages: cv.languages,
      licence: cv.licence,
    }
  } catch {
    return null
  }
}
