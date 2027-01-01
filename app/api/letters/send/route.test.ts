import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

const state = vi.hoisted(() => ({
  user: { id: "u1" } as null | { id: string },
  send: vi.fn(),
  provider: true,
  addMessage: vi.fn(),
}))
vi.mock("@/lib/horizon/case", () => ({
  createCaseEngine: async () => ({ userId: "u1", repository: { getMine: async (id: string) => ({ data: id.startsWith("a") ? { id, conversationLocale: "bg" } : null, error: null }), addMessage: state.addMessage } }),
}))

vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({ auth: { getUser: async () => ({ data: { user: state.user } }) } }),
}))
vi.mock("@/lib/horizon/send/registry", () => ({
  resolveGoogleProvider: async () => (state.provider ? { send: state.send } : null),
}))
vi.mock("@/lib/office/supabase/record-audit-event", () => ({ recordAuditEvent: async () => true }))
vi.mock("@/lib/rate-limit", () => ({ checkRateLimit: () => ({ allowed: true, retryAfter: 0 }) }))

import { POST } from "./route"

function form(fields: Record<string, string>, file?: File) {
  const data = new FormData()
  for (const [key, value] of Object.entries(fields)) data.set(key, value)
  if (file) data.set("file", file)
  return new Request("http://localhost/api/letters/send", { method: "POST", body: data })
}
const ok = { to: "amt@example.de", subject: "Anfrage", body: "Sehr geehrte Damen und Herren, bitte um Rückruf.", confirmRecipient: "true", confirmContent: "true" }
const pdf = () => new File([new TextEncoder().encode("%PDF-1.4 test")], "scan.pdf", { type: "application/pdf" })

beforeEach(() => {
  state.user = { id: "u1" }
  state.provider = true
  state.addMessage.mockReset()
  state.addMessage.mockResolvedValue({ data: { id: "n" }, error: null })
  state.send.mockReset()
  state.send.mockResolvedValue({ status: "SENT", providerMessageId: "m1", acceptedAt: "now", metadata: {} })
})

describe("POST /api/letters/send", () => {
  it("requires a session", async () => {
    state.user = null
    expect((await POST(form(ok))).status).toBe(401)
  })
  it("never sends without both confirmations", async () => {
    expect((await POST(form({ ...ok, confirmContent: "false" }))).status).toBe(400)
    expect((await POST(form({ ...ok, confirmRecipient: "false" }))).status).toBe(400)
    expect(state.send).not.toHaveBeenCalled()
  })
  it("refuses a text with open placeholders", async () => {
    const response = await POST(form({ ...ok, body: "Name: [Name]" }))
    expect((await response.json()).code).toBe("PLACEHOLDERS_REMAIN")
    expect(state.send).not.toHaveBeenCalled()
  })
  it("rejects a file whose bytes are not a PDF", async () => {
    const fake = new File([new TextEncoder().encode("not a pdf")], "x.pdf", { type: "application/pdf" })
    expect((await (await POST(form(ok, fake))).json()).code).toBe("FILE_INVALID_SIGNATURE")
  })
  it("reports a missing Gmail connection", async () => {
    state.provider = false
    const response = await POST(form(ok, pdf()))
    expect(response.status).toBe(409)
    expect((await response.json()).code).toBe("CUSTOMER_GMAIL_UNAVAILABLE")
  })
  it("sends the confirmed text with the document attached", async () => {
    const response = await POST(form(ok, pdf()))
    expect(response.status).toBe(200)
    const message = state.send.mock.calls[0][0]
    expect(message.to).toBe("amt@example.de")
    expect(message.attachments).toHaveLength(1)
    expect(message.attachments[0].filename).toBe("scan.pdf")
  })
  it("does not claim success when the provider fails", async () => {
    state.send.mockResolvedValue({ status: "FAILED", classification: "transport_error", detail: "x" })
    expect((await POST(form(ok))).status).toBe(502)
  })
  it("notes the sending in the caller's own conversation only, and never when it failed", async () => {
    const sourceId = "11111111-1111-4111-8111-111111111111"
    const mine = "a1111111-1111-4111-8111-111111111111"
    await POST(form({ ...ok, caseId: mine, sourceId }))
    expect(state.addMessage).toHaveBeenCalledWith(mine, expect.objectContaining({ idempotencyKey: `letter-sent:${sourceId}` }))
    state.addMessage.mockClear()
    await POST(form({ ...ok, caseId: "b1111111-1111-4111-8111-111111111111", sourceId }))
    state.send.mockResolvedValue({ status: "FAILED", classification: "transport_error", detail: "x" })
    await POST(form({ ...ok, caseId: mine, sourceId }))
    expect(state.addMessage).not.toHaveBeenCalled()
    state.addMessage.mockRejectedValue(new Error("db"))
    state.send.mockResolvedValue({ status: "SENT", providerMessageId: "m1", acceptedAt: "now", metadata: {} })
    expect((await POST(form({ ...ok, caseId: mine, sourceId }))).status).toBe(200)
  })
})

describe("answers by mail", () => {
  const caseId = "a1111111-2222-4333-8444-555555555555"
  beforeEach(() => {
    vi.stubEnv("HORIZON_INBOUND_DOMAIN", "reply.example.de")
    vi.stubEnv("HORIZON_INBOUND_SECRET", "s".repeat(32))
    vi.stubEnv("BREVO_API_KEY", "k")
  })
  afterEach(() => vi.unstubAllEnvs())
  it("sends the case's signed address as Reply-To and says the answer comes to the chat", async () => {
    const response = await POST(form({ ...ok, caseId, sourceId: "b1111111-2222-4333-8444-555555555555" }))
    expect(await response.json()).toMatchObject({ status: "sent", replyCaseId: caseId })
    expect(state.send.mock.calls[0][0].replyTo).toMatch(/^a-a1111111222243338444555555555555-[0-9a-f]{16}@reply\.example\.de$/)
  })
})
