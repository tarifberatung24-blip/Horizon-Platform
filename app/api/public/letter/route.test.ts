import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

const validAnswer = {
  senderType: "tax_office",
  senderName: "Finanzamt Saarlouis",
  subject: "Steuerbescheid 2025",
  meaning: "Обяснение на писмото.",
  deadline: "2026-12-20",
  deadlineEvidence: "innerhalb eines Monats",
  urgency: "medium",
  consequences: "Нищо не се случва.",
  legalBasis: "",
  options: [],
  nextSteps: ["Провери сумата."],
  replyNeeded: true,
  replyDraftDe: "Sehr geehrte Damen und Herren, SECRET DRAFT",
  confidence: 0.9,
}

const state = vi.hoisted(() => ({
  rateKeys: [] as string[],
  blockKey: null as null | string,
  aiCalls: [] as string[],
  aiError: null as null | Error,
  ocrText: "Finanzamt Saarlouis SECRET LETTER TEXT mit einer Frist bis zum 20.12.2026" as string,
  ocrConfidence: 0.9,
  errors: [] as string[],
}))

vi.mock("@/lib/rate-limit-durable", () => ({
  checkRateLimitDurable: async (key: string) => {
    state.rateKeys.push(key)
    return state.blockKey && key.includes(state.blockKey) ? { allowed: false, remaining: 0, retryAfter: 60 } : { allowed: true, remaining: 1, retryAfter: 0 }
  },
}))
vi.mock("@/lib/letters/letter-text", () => ({
  extractLetterText: async () => (state.ocrText ? { status: "extracted", text: state.ocrText, source: "ocr", ocrConfidence: state.ocrConfidence, complete: true } : { status: "no_text" }),
}))
vi.mock("@/lib/letters/explainer-ai", () => ({
  letterExplainerProviderLabel: () => "groq:test",
  explainLetterWithAi: async (text: string) => {
    state.aiCalls.push(text)
    if (state.aiError) throw state.aiError
    return validAnswer
  },
}))

import { POST } from "./route"

const pdf = () => new File([new TextEncoder().encode("%PDF-1.4 test")], "brief.pdf", { type: "application/pdf" })
const call = (file: File | null = pdf(), headers: Record<string, string> = {}) => {
  const form = new FormData()
  if (file) form.append("file", file)
  form.append("locale", "bg")
  return POST(new Request("https://test.local/api/public/letter", { method: "POST", body: form, headers }))
}

beforeEach(() => {
  vi.stubEnv("HORIZON_PUBLIC_LETTER", "on")
  state.rateKeys = []
  state.blockKey = null
  state.aiCalls = []
  state.aiError = null
  state.ocrText = "Finanzamt Saarlouis SECRET LETTER TEXT mit einer Frist bis zum 20.12.2026"
  state.ocrConfidence = 0.9
  state.errors = []
  vi.spyOn(console, "error").mockImplementation((...args: unknown[]) => { state.errors.push(args.map(String).join(" ")) })
  vi.spyOn(console, "log").mockImplementation((...args: unknown[]) => { state.errors.push(args.map(String).join(" ")) })
})
afterEach(() => vi.unstubAllEnvs())

describe("POST /api/public/letter", () => {
  it("explains a letter without an account, returns no reply draft and never logs the text", async () => {
    const response = await call(pdf(), { "fly-client-ip": "203.0.113.7" })
    expect(response.status).toBe(200)
    const body = await response.json()
    expect(body.status).toBe("ready")
    expect(body.result.explanation.subject).toBe("Steuerbescheid 2025")
    expect(body.result.explanation.replyDraftDe).toBeNull()
    expect(JSON.stringify(body)).not.toContain("SECRET")
    expect(state.errors.join(" ")).not.toContain("SECRET")
    expect(state.rateKeys).toEqual([
      "public-letter:burst:203.0.113.7",
      "public-letter:daily:203.0.113.7",
      "public-letter:global:daily",
    ])
  })

  it("is closed in production unless switched on", async () => {
    vi.stubEnv("HORIZON_PUBLIC_LETTER", "")
    vi.stubEnv("NODE_ENV", "production")
    const response = await call()
    expect(response.status).toBe(503)
    expect((await response.json()).code).toBe("PUBLIC_LETTER_DISABLED")
    expect(state.aiCalls).toHaveLength(0)
    expect(state.rateKeys).toHaveLength(0)
  })

  it("answers 429 per visitor and for the global daily cap, before any AI call", async () => {
    state.blockKey = "burst:203.0.113.7"
    expect((await call(pdf(), { "fly-client-ip": "203.0.113.7" })).status).toBe(429)
    state.blockKey = "global"
    const response = await call(pdf(), { "fly-client-ip": "198.51.100.1" })
    expect(response.status).toBe(429)
    expect(response.headers.get("Retry-After")).toBe("60")
    expect(state.aiCalls).toHaveLength(0)
  })

  it("rejects an oversized request, a wrong file and a missing file", async () => {
    expect((await call(pdf(), { "content-length": String(50 * 1024 * 1024) })).status).toBe(413)
    expect((await call(new File(["x"], "a.exe", { type: "application/x-msdownload" }))).status).toBe(400)
    expect((await call(new File(["not a pdf"], "a.pdf", { type: "application/pdf" }))).status).toBe(400)
    expect((await call(null)).status).toBe(400)
    expect(state.aiCalls).toHaveLength(0)
  })

  it("caps confidence at the reading's and handles unreadable letters and AI failures", async () => {
    state.ocrConfidence = 0.4
    expect((await (await call()).json()).result.explanation.confidence).toBe(0.4)
    state.ocrText = ""
    expect((await call()).status).toBe(422)
    state.ocrText = "Finanzamt Saarlouis SECRET LETTER TEXT mit einer Frist bis zum 20.12.2026"
    state.aiError = new Error("AI_PROVIDER_NOT_CONFIGURED")
    const failed = await call()
    expect(failed.status).toBe(503)
    expect((await failed.json()).code).toBe("AI_PROVIDER_NOT_CONFIGURED")
    expect(state.errors.join(" ")).not.toContain("SECRET")
  })
})
