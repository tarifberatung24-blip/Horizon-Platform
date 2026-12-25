import { beforeEach, describe, expect, it, vi } from "vitest"

const state = vi.hoisted(() => ({
  user: { id: "user-1" } as null | { id: string },
  inserts: [] as Array<{ table: string; row: Record<string, unknown> }>,
  deletes: 0,
}))

vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({
    auth: { getUser: async () => ({ data: { user: state.user } }) },
    from: (table: string) => ({
      insert: async (row: Record<string, unknown>) => { state.inserts.push({ table, row }); return { error: null } },
      delete: () => ({ eq: () => ({ eq: async () => { state.deletes += 1; return { error: null } } }) }),
    }),
  }),
}))
vi.mock("@/lib/supabase/household", () => ({ ensureHousehold: async () => "household-1" }))
vi.mock("@/lib/office/supabase/record-audit-event", () => ({ recordAuditEvent: async () => true }))
vi.mock("@/lib/rate-limit-durable", () => ({ checkRateLimitDurable: async () => ({ allowed: true, remaining: 1, retryAfter: 0 }) }))

import { POST } from "./route"

const result = {
  kind: "letter_explanation",
  version: 1,
  locale: "bg",
  provider: "groq:test",
  explanation: {
    senderType: "tax_office", senderName: "Finanzamt", subject: "Steuerbescheid", meaning: "Обяснение.", deadline: "2026-12-20",
    deadlineEvidence: "", urgency: "medium", consequences: "", legalBasis: "", options: [], nextSteps: ["Провери."],
    replyDraftDe: "client supplied draft", confidence: 0.9,
  },
}
const call = (body: unknown) => POST(new Request("https://test.local/api/public/letter/claim", { method: "POST", body: typeof body === "string" ? body : JSON.stringify(body) }))

beforeEach(() => {
  state.user = { id: "user-1" }
  state.inserts = []
  state.deletes = 0
})

describe("POST /api/public/letter/claim", () => {
  it("requires a signed-in user", async () => {
    state.user = null
    expect((await call({ result })).status).toBe(401)
    expect(state.inserts).toHaveLength(0)
  })

  it("saves the explanation as the caller's own letter, text only, without a client reply draft", async () => {
    const response = await call({ result })
    expect(response.status).toBe(201)
    const [document, analysis] = state.inserts
    expect(document.table).toBe("documents")
    expect(document.row.household_id).toBe("household-1")
    expect(analysis.table).toBe("document_analysis_results")
    expect(analysis.row.user_id).toBe("user-1")
    expect(analysis.row.document_id).toBe((await response.json()).documentId)
    const stored = analysis.row.result as { explanation: { replyDraftDe: string | null }; provider: string }
    expect(stored.explanation.replyDraftDe).toBeNull()
    expect(stored.provider).toBe("public")
  })

  it("refuses anything that is not a current explanation or is too large", async () => {
    expect((await call("not json")).status).toBe(400)
    expect((await call({ result: { kind: "other" } })).status).toBe(400)
    expect((await call(["x"])).status).toBe(400)
    expect((await call({ result: { ...result, explanation: { ...result.explanation, meaning: "x".repeat(5000) } } })).status).toBe(400)
    expect((await call({ result, pad: "x".repeat(50_000) })).status).toBe(400)
    expect(state.inserts).toHaveLength(0)
  })
})
