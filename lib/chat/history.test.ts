import { describe, expect, it } from "vitest"
import { buildChatHistory } from "./history"
import { formatStoredEmail, parseStoredEmail } from "./stored-email"

const CASE = "c1"

describe("buildChatHistory", () => {
  it("rebuilds the conversation in time order, with the answer after its question", () => {
    const items = buildChatHistory({
      caseId: CASE,
      messages: [
        { id: "m2", role: "assistant", content: "Отговор", createdAt: "2026-12-15T10:00:30Z" },
        { id: "m1", role: "user", content: "Въпрос", createdAt: "2026-12-15T10:00:00Z" },
      ],
      runs: [{ id: "r1", caseId: CASE, status: "completed", createdAt: "2026-12-15T10:00:01Z" }],
    })
    expect(items.map((item) => item.id)).toEqual(["msg-m1", "answer-m2"])
    expect(items[1]).toMatchObject({ kind: "assistant", text: "Отговор" })
  })

  it("keeps a card for a run that still needs the user and drops finished ones", () => {
    const items = buildChatHistory({
      caseId: CASE,
      messages: [{ id: "m1", role: "user", content: "Q", createdAt: "2026-12-15T10:00:00Z" }],
      runs: [
        { id: "wait", caseId: CASE, status: "awaiting_approval", createdAt: "2026-12-15T10:00:00Z" },
        { id: "bad", caseId: CASE, status: "failed", createdAt: "2026-12-15T10:05:00Z" },
        { id: "gone", caseId: CASE, status: "cancelled", createdAt: "2026-12-15T10:06:00Z" },
      ],
    })
    expect(items.map((item) => item.id)).toEqual(["msg-m1", "run-wait", "run-bad"])
    expect(items[1]).toMatchObject({ kind: "run", runId: "wait", caseId: CASE, status: "awaiting_approval", busy: false })
  })

  it("is empty for a case with nothing stored", () => {
    expect(buildChatHistory({ caseId: CASE, messages: [], runs: [] })).toEqual([])
  })

  it("brings an e-mail back as its card, signed, with recipient, and knows when it was sent", () => {
    const at = "2026-12-28T00:00:00Z"
    const content = formatStoredEmail({ subject: "Treffen", german: "Hallo,\n\nich komme später.\n\nViele Grüße\n[Name]", bulgarian: "Здравей,\n\nзакъснявам.\n\nПоздрави\n[Name]" })
    const messages = [
      { id: "m1", role: "user" as const, content: "Подготви имейл до x@example.de, че закъснявам", createdAt: at },
      { id: "m2", role: "assistant" as const, content, createdAt: at, idempotencyKey: "generate-letter:german:c1:abc" },
    ]
    const [, card] = buildChatHistory({ caseId: CASE, messages, runs: [], signerName: "Ivan Petrov" })
    expect(card).toMatchObject({ kind: "email", to: "x@example.de", sent: false, sourceId: "m2", letter: { subject: "Treffen", german: "Hallo,\n\nich komme später.\n\nViele Grüße\nIvan Petrov" } })
    expect(card.kind === "email" && card.letter?.bulgarian).toMatch(/Ivan Petrov$/)
    const later = buildChatHistory({ caseId: CASE, messages: [...messages, { id: "m3", role: "assistant", content: "Изпратено до new@example.de", createdAt: at, idempotencyKey: "letter-sent:m2" }], runs: [] })
    expect(later).toHaveLength(2)
    expect(later[1]).toMatchObject({ kind: "email", sent: true, to: "new@example.de" })
  })

  it("reads an e-mail stored before the subject was kept", () => {
    expect(parseStoredEmail("Hallo,\n\nTest.")).toEqual({ subject: "", german: "Hallo,\n\nTest.", bulgarian: "" })
  })

  it("brings a phone call back as its report, and a call still under way as a card that keeps looking", () => {
    const report = { id: "m1", role: "assistant" as const, content: "**Разговор с Jobcenter**", createdAt: "2026-12-28T10:00:00Z", idempotencyKey: "phone-report:call-1:recorded" }
    const items = buildChatHistory({ caseId: CASE, messages: [report], runs: [], pendingCalls: [{ callId: "call-2", callee: "AOK" }] })
    expect(items).toEqual([
      { id: "phone-call-1", kind: "phone", card: { step: "done", caseId: CASE, report: { callId: "call-1", text: report.content, recording: true, retold: false, offers: [], vollmachtRequired: false, vollmachtEmail: "", vollmachtReason: "" } } },
      { id: "phone-call-2", kind: "phone", card: { step: "calling", caseId: CASE, call: { callId: "call-2", callee: "AOK" } } },
    ])
  })
})

describe("buildChatHistory with stored chat cards", () => {
  it("brings back what was typed, the service card and the document result", () => {
    const card = (id: string, second: number, value: object) => ({ id, role: "assistant" as const, content: JSON.stringify(value), createdAt: `2027-01-01T10:00:0${second}Z`, idempotencyKey: `chat-card:${CASE}:${id}` })
    const documentId = "11111111-1111-4111-8111-111111111111"
    const items = buildChatHistory({
      caseId: CASE,
      messages: [
        card("u", 1, { kind: "user", id: "msg-a", text: "търся работа" }),
        card("s", 2, { kind: "service", id: "service-jobs--", service: "jobs", search: { what: "", where: "" } }),
        card("d", 3, { kind: "document", id: `document-${documentId}-contract`, filename: "dogovor.pdf", documentId, documentKind: "contract", result: { type: "contract", fields: { provider: "Test GmbH" } } }),
        card("bad", 4, { kind: "nothing" }),
      ],
      runs: [],
    })
    expect(items.map((item) => item.kind)).toEqual(["user", "service", "document"])
    expect(items[2]).toMatchObject({ filename: "dogovor.pdf", phase: "ready", result: { fields: { provider: "Test GmbH" } } })
  })
})
