import { beforeEach, describe, expect, it, vi } from "vitest"
import type { CaseEngineRepository } from "@/lib/horizon/case"
import type { CallState } from "./agent-client"
import { berlinTime, phoneReportSchema, phoneReportText } from "./report"
import { checkCall, chooseTime, isOpenCall, listCalls, previewCall, startCall, type StartCallInput } from "./service"

type Row = Record<string, unknown>
const CALL = "11111111-1111-4111-8111-111111111111"

/** The spine in memory, with its real rule: the same idempotency key returns the first row. */
function spine() {
  const store = { cases: [{ id: "c1", title: "Muster Inkasso", institution: "Muster Inkasso GmbH", deadline: null }] as Row[], audit: [] as Row[], messages: [] as Row[], tasks: [] as Row[] }
  const once = (rows: Row[], key: string | undefined | null, row: Row) => {
    const old = key ? rows.find((item) => item.idempotencyKey === key) : undefined
    if (old) return { data: old, error: null }
    const saved: Row = { id: `r${rows.length}`, idempotencyKey: key ?? null, ...row }
    rows.push(saved)
    return { data: saved, error: null }
  }
  const repository = {
    getMine: async (id: string) => ({ data: store.cases.find((item) => item.id === id) ?? null, error: null }),
    listMine: async () => ({ data: store.cases, error: null }),
    listFacts: async () => ({ data: [], error: null }),
    loadLetterMaterial: async () => ({ data: [{ explanation: { senderName: "Muster Inkasso GmbH", subject: "Mahnung", deadline: null, meaning: "" }, text: "Telefon: 030 1234567" }], error: null }),
    listDocumentPages: async () => ({ data: [], error: null }),
    listMessages: async () => ({ data: store.messages, error: null }),
    listAudit: async () => ({ data: store.audit, error: null }),
    appendAudit: vi.fn(async (caseId: string, action: string, metadata: Row, options: { idempotencyKey: string }) => once(store.audit, options.idempotencyKey, { caseId, action, metadata })),
    addMessage: vi.fn(async (caseId: string, message: Row) => once(store.messages, message.idempotencyKey as string, { caseId, createdAt: "2026-12-28T10:00:00Z", ...message })),
    createTask: async (_id: string, task: Row) => once(store.tasks, null, task),
    createCase: async (input: Row) => {
      const row = { id: "c-new", ...input }
      store.cases.push(row)
      return { data: row, error: null }
    },
    listMyAudit: async (actions: string[]) => ({ data: store.audit.filter((event) => actions.includes(String(event.action))).reverse(), error: null }),
    listMyMessagesByKey: async (prefix: string) => ({ data: store.messages.filter((item) => String(item.idempotencyKey).startsWith(prefix)).reverse(), error: null }),
    findCaseByServiceRequestId: async () => ({ data: null, error: null }),
  }
  return { store, repository: repository as unknown as CaseEngineRepository, raw: repository }
}

const input: StartCallInput = { callId: CALL, caseId: "c1", number: "030 1234567", callee: "Muster Inkasso GmbH", task: "Поискай разсрочване", callLanguage: "de", locale: "bg", client: "Ivan Primerov" }
const report = phoneReportSchema.parse({ outcome: "solved", recording: true, summary: "Готово.", clarified: ["60 евро"], open: ["Прати молба"], appointment: { date: "2027-01-14", time: "10:30", place: "Zimmer 214" } })

let base: ReturnType<typeof spine>
beforeEach(() => {
  base = spine()
})
const agent = (state: CallState = { state: "calling" }) => ({ send: vi.fn(async () => "started" as const), read: vi.fn(async () => state) })

describe("a call from a case", () => {
  it("shows what the case knows before the yes", async () => {
    const preview = await previewCall(base.repository, { task: "Обади се на Inkasso" })
    expect(preview).toMatchObject({ caseId: "c1", callee: "Muster Inkasso GmbH", numbers: ["+49301234567"] })
    expect(preview.context).toContain("Mahnung")
  })

  it("records the yes before anything rings and hands over the case", async () => {
    const phone = agent()
    phone.send.mockImplementation(async () => {
      expect(base.store.audit).toHaveLength(1)
      return "started"
    })
    expect(await startCall(base.repository, phone, input)).toEqual({ status: "started", caseId: "c1" })
    expect(phone.send).toHaveBeenCalledWith(expect.objectContaining({ id: CALL, number: "+49301234567", client: "Ivan Primerov", reportLanguage: "bg", context: expect.stringContaining("Mahnung") }))
    expect(JSON.stringify(base.store.audit)).not.toContain("301234567")
  })

  it("does not ring without the record, for a foreign case or a bad number", async () => {
    const phone = agent()
    expect(await startCall(base.repository, phone, { ...input, number: "0900 123456" })).toEqual({ status: "invalid_number" })
    expect(await startCall(base.repository, phone, { ...input, caseId: "someone-else" })).toEqual({ status: "case_not_found" })
    base.raw.appendAudit.mockResolvedValueOnce({ data: null, error: { message: "down" } } as never)
    expect(await startCall(base.repository, phone, input)).toEqual({ status: "not_saved" })
    expect(phone.send).not.toHaveBeenCalled()
  })

  it("opens a case when there is none and closes a refused call", async () => {
    const phone = { ...agent(), send: vi.fn(async () => "number_not_allowed" as const) }
    expect(await startCall(base.repository, phone, { ...input, caseId: null })).toEqual({ status: "number_not_allowed" })
    expect(base.store.cases.at(-1)).toMatchObject({ id: "c-new", institution: "Muster Inkasso GmbH", serviceRequestId: CALL })
    expect(base.store.audit.map((event) => event.action)).toEqual(["phone_call_requested", "phone_call_finished"])
  })

  it("files report and appointment once, however many pages are looking", async () => {
    const phone = agent({ state: "done", report })
    await startCall(base.repository, phone, input)
    const both = await Promise.all([checkCall(base.repository, phone, "c1", CALL), checkCall(base.repository, phone, "c1", CALL)])
    const again = await checkCall(base.repository, phone, "c1", CALL)
    for (const seen of [...both, again]) expect(seen).toMatchObject({ state: "done", callId: CALL, recording: true })
    expect(base.store.messages.filter((message) => message.role === "assistant")).toHaveLength(1)
    expect(base.store.tasks).toEqual([expect.objectContaining({ type: "reminder", dueAt: "2027-01-14T09:30:00.000Z" })])
  })

  it("keeps the call open while the agent is away or the report cannot be saved", async () => {
    await startCall(base.repository, agent(), input)
    expect(await checkCall(base.repository, agent({ state: "unreachable" }), "c1", CALL)).toEqual({ state: "unreachable" })
    base.raw.addMessage.mockResolvedValueOnce({ data: null, error: { message: "down" } } as never)
    expect(await checkCall(base.repository, agent({ state: "done", report }), "c1", CALL)).toEqual({ state: "unreachable" })
    expect(await checkCall(base.repository, agent({ state: "done", report }), "c1", CALL)).toMatchObject({ state: "done", reminderSaved: true })
  })

  it("closes a refused call when the line is busy, leaving nothing pending", async () => {
    const phone = { ...agent(), send: vi.fn(async () => "line_busy" as const) }
    expect(await startCall(base.repository, phone, input)).toEqual({ status: "line_busy" })
    expect(base.store.audit.map((event) => event.action)).toEqual(["phone_call_requested", "phone_call_finished"])
    expect(await isOpenCall(base.repository, "c1", CALL)).toBe(false)
    expect(await listCalls(base.repository)).toMatchObject({ pending: [] })
  })

  const age = (ms: number) => {
    base.store.audit.find((event) => event.action === "phone_call_requested")!.createdAt = new Date(Date.now() - ms).toISOString()
  }

  it.each([16 * 60_000, 30 * 60 * 60_000])("files a ready report however late the person looks (%i ms)", async (ms) => {
    await startCall(base.repository, agent(), input)
    age(ms)
    expect(await checkCall(base.repository, agent({ state: "done", report }), "c1", CALL)).toMatchObject({ state: "done", filedNow: true, reminderSaved: true })
    expect(base.store.audit.some((event) => event.action === "phone_call_gave_up")).toBe(false)
  })

  it.each(["waiting", "calling", "unreachable"] as const)("keeps a %s call open after 16 minutes", async (state) => {
    await startCall(base.repository, agent(), input)
    age(16 * 60_000)
    expect(await checkCall(base.repository, agent({ state }), "c1", CALL)).toEqual({ state })
    expect(await isOpenCall(base.repository, "c1", CALL)).toBe(true)
  })

  it.each(["calling", "unreachable"] as const)("closes a %s call past the cap once, and it leaves the pending list", async (state) => {
    await startCall(base.repository, agent(), input)
    age(25 * 60 * 60_000)
    expect(await checkCall(base.repository, agent({ state }), "c1", CALL)).toEqual({ state: "failed" })
    expect(await checkCall(base.repository, agent({ state }), "c1", CALL)).toEqual({ state: "failed" })
    const gaveUp = base.store.audit.filter((event) => event.action === "phone_call_gave_up")
    expect(gaveUp).toHaveLength(1)
    expect(gaveUp[0]).toMatchObject({ metadata: { callId: CALL, reason: "cap_exceeded", capMs: 24 * 60 * 60_000 } })
    expect(await isOpenCall(base.repository, "c1", CALL)).toBe(false)
    expect(await listCalls(base.repository)).toMatchObject({ pending: [] })
  })

  it("finishes a call normally when the agent comes back before the cap", async () => {
    await startCall(base.repository, agent(), input)
    expect(await checkCall(base.repository, agent({ state: "calling" }), "c1", CALL)).toEqual({ state: "calling" })
    expect(await checkCall(base.repository, agent({ state: "done", report }), "c1", CALL)).toMatchObject({ state: "done", filedNow: true })
    expect(base.store.audit.some((event) => event.action === "phone_call_gave_up")).toBe(false)
  })

  it("lists the person's calls across cases: open ones first as open, then as reports", async () => {
    await startCall(base.repository, agent(), input)
    expect(await listCalls(base.repository)).toEqual({ pending: [{ callId: CALL, callee: "Muster Inkasso GmbH", caseId: "c1" }], reports: [] })
    expect(await isOpenCall(base.repository, "c1", CALL)).toBe(true)
    expect(await checkCall(base.repository, agent({ state: "done", report }), "c1", CALL)).toMatchObject({ filedNow: true })
    expect(await checkCall(base.repository, agent({ state: "done", report }), "c1", CALL)).toMatchObject({ filedNow: false })
    expect(await listCalls(base.repository)).toMatchObject({ pending: [], reports: [{ callId: CALL, caseId: "c1", callee: "Muster Inkasso GmbH", recording: true, retold: false }] })
    expect(await isOpenCall(base.repository, "c1", CALL)).toBe(false)
  })

  it("closes a call that broke off, without a report", async () => {
    await startCall(base.repository, agent(), input)
    expect(await checkCall(base.repository, agent({ state: "failed" }), "c1", CALL)).toEqual({ state: "failed" })
    expect(await checkCall(base.repository, agent({ state: "done", report }), "c1", CALL)).toEqual({ state: "failed" })
  })
})

it("writes the report in the person's language and knows summer time", () => {
  const text = phoneReportText(report, "Jobcenter", "bg")
  for (const part of ["**Разговор с Jobcenter**", "14.01.2027, 10:30, Zimmer 214", "• 60 евро", "• Прати молба"]) expect(text).toContain(part)
  expect(berlinTime("2027-07-14", "10:30")).toBe("2027-07-14T08:30:00.000Z")
  expect(berlinTime("2027-01-14", "10:30")).toBe("2027-01-14T09:30:00.000Z")
})

describe("the power of attorney (Vollmacht) the office asks for", () => {
  const withPower = phoneReportSchema.parse({
    outcome: "partly",
    recording: false,
    summary: "Инкасото иска пълномощно.",
    clarified: [],
    open: ["Изпрати пълномощно"],
    appointment: null,
    offers: [],
    vollmacht_required: true,
    vollmacht_email: "vollmacht@muster-inkasso.de",
    vollmacht_reason: "Представител без пълномощно не говори по дела.",
  })

  it("keeps the three fields when the schema reads them", () => {
    expect(withPower).toMatchObject({
      vollmacht_required: true,
      vollmacht_email: "vollmacht@muster-inkasso.de",
      vollmacht_reason: "Представител без пълномощно не говори по дела.",
    })
  })

  it("falls back to no power of attorney when the agent says nothing about one", () => {
    const plain = phoneReportSchema.parse({ outcome: "solved", recording: false, summary: "Готово.", clarified: [], open: [], appointment: null, offers: [] })
    expect(plain).toMatchObject({ vollmacht_required: false, vollmacht_email: "", vollmacht_reason: "" })
  })

  it("survives the whole trip from the agent to the case", async () => {
    await startCall(base.repository, agent(), input)
    const done = await checkCall(base.repository, agent({ state: "done", report: withPower }), "c1", CALL)
    expect(done).toMatchObject({
      state: "done",
      filedNow: true,
      vollmachtRequired: true,
      vollmachtEmail: "vollmacht@muster-inkasso.de",
      vollmachtReason: "Представител без пълномощно не говори по дела.",
    })
    // The finished call carries it in the audit, and reading the case back keeps it.
    const finished = base.store.audit.find((event) => event.action === "phone_call_finished")
    expect(finished?.metadata).toMatchObject({
      callId: CALL,
      outcome: "partly",
      vollmacht: { required: true, email: "vollmacht@muster-inkasso.de", reason: "Представител без пълномощно не говори по дела." },
    })
    const overview = await listCalls(base.repository)
    expect(overview.reports[0]).toMatchObject({
      callId: CALL,
      caseId: "c1",
      vollmachtRequired: true,
      vollmachtEmail: "vollmacht@muster-inkasso.de",
      vollmachtReason: "Представител без пълномощно не говори по дела.",
    })
    // A second look at the same call reads it back from the case, not from the agent.
    const again = await checkCall(base.repository, agent({ state: "calling" }), "c1", CALL)
    expect(again).toMatchObject({
      state: "done",
      filedNow: false,
      vollmachtRequired: true,
      vollmachtEmail: "vollmacht@muster-inkasso.de",
      vollmachtReason: "Представител без пълномощно не говори по дела.",
    })
  })
})

describe("ringing an office again that asked for a Vollmacht", () => {
  const asked = phoneReportSchema.parse({ outcome: "partly", summary: "Иска пълномощно.", offers: [{ date: "2099-01-14", time: "10:30", place: "" }], vollmacht_required: true, vollmacht_email: "post@example.com" })
  const sent = { sentAt: "2027-01-02T09:00:00Z", recipient: "post@example.com", reference: "HZN-1" }
  const second = { ...input, callId: "33333333-3333-4333-8333-333333333333" }
  const first = async () => {
    await startCall(base.repository, agent(), input)
    await checkCall(base.repository, agent({ state: "done", report: asked }), "c1", CALL)
  }

  it("does not ring before a signed Vollmacht has gone out, also not for a chosen time", async () => {
    await first()
    const phone = agent()
    expect(await startCall(base.repository, phone, second)).toEqual({ status: "vollmacht_missing" })
    expect(await startCall(base.repository, phone, second, async () => null)).toEqual({ status: "vollmacht_missing" })
    expect(await chooseTime(base.repository, phone, { caseId: "c1", callId: CALL, choice: { date: "2099-01-14", time: "10:30" }, locale: "bg", client: "Ivan Primerov" })).toEqual({ status: "vollmacht_missing" })
    expect(phone.send).not.toHaveBeenCalled()
  })

  it("rings with the date and address of the sending in what the consultant knows", async () => {
    await first()
    const phone = agent()
    expect(await startCall(base.repository, phone, second, async () => sent)).toMatchObject({ status: "started" })
    expect(phone.send).toHaveBeenCalledWith(expect.objectContaining({ context: expect.stringContaining("am 02.01.2027 per E-Mail an post@example.com geschickt") }))
  })

  it("leaves other offices alone", async () => {
    await first()
    const phone = agent()
    expect(await startCall(base.repository, phone, { ...second, callee: "Stadtwerke Muster" })).toMatchObject({ status: "started" })
    expect(phone.send).toHaveBeenCalledWith(expect.objectContaining({ context: expect.not.stringContaining("Vollmacht verschickt") }))
  })
})

describe("the second call that confirms a chosen time", () => {
  const offers = [{ date: "2099-01-14", time: "10:30", place: "Zimmer 214" }, { date: "2099-01-15", time: "09:00", place: "" }]
  const offered = phoneReportSchema.parse({ outcome: "partly", recording: false, summary: "Има два часа.", clarified: [], open: [], appointment: null, offers })
  const choose = { caseId: "c1", callId: CALL, locale: "bg" as const, client: "Ivan Primerov" }

  async function first() {
    await startCall(base.repository, agent(), input)
    await checkCall(base.repository, agent({ state: "done", report: offered }), "c1", CALL)
  }

  it("keeps the offers with the finished call and books nothing by itself", async () => {
    await first()
    expect(base.store.tasks).toHaveLength(0)
    expect((await listCalls(base.repository)).reports[0].offers).toEqual(offers)
  })

  it("rings the same office again with the chosen time, once for two presses", async () => {
    await first()
    const phone = agent()
    const [a, b] = [await chooseTime(base.repository, phone, { ...choose, choice: offers[0] }), await chooseTime(base.repository, phone, { ...choose, choice: offers[0] })]
    expect(b).toEqual({ status: "answered" })
    expect(phone.send).toHaveBeenCalledTimes(1)
    expect(a).toMatchObject({ status: "started", call: { callee: "Muster Inkasso GmbH" } })
    expect(phone.send).toHaveBeenCalledWith(expect.objectContaining({ follows: CALL, confirm: offers[0] }))
    expect(JSON.stringify(phone.send.mock.calls)).not.toContain("\"number\"")
    expect(base.store.audit.filter((event) => (event.metadata as Row).follows === CALL)).toHaveLength(1)
  })

  it("passes the person's own words and refuses a time that was not offered", async () => {
    await first()
    const phone = agent()
    expect(await chooseTime(base.repository, phone, { ...choose, choice: { date: "2099-02-01", time: "10:00" } })).toEqual({ status: "answered" })
    expect(phone.send).not.toHaveBeenCalled()
    await chooseTime(base.repository, phone, { ...choose, choice: { wish: "само следобед" } })
    expect(phone.send).toHaveBeenCalledWith(expect.objectContaining({ task: expect.stringContaining("само следобед"), confirm: undefined }))
  })
})

describe("the RedHead stamp", () => {
  const filed = async (extra: object) => {
    await startCall(base.repository, agent(), input)
    const report = phoneReportSchema.parse({ outcome: "solved", summary: "Готово.", ...extra })
    return checkCall(base.repository, agent({ state: "done", report }), "c1", CALL)
  }

  it("stands under a report that passed, and is kept on the case", async () => {
    expect(await filed({ check: { status: "passed", notes: [] } })).toMatchObject({ text: expect.stringContaining("⛑️ Проверено") })
    const audit = (await base.repository.listAudit("c1")).data ?? []
    expect(audit.find((event) => event.action === "phone_call_finished")?.metadata.redhead).toEqual({ status: "passed", notes: [] })
  })

  it("shows the notes of a returned call with the words that caused them", async () => {
    const check = { status: "returned", notes: [{ id: "promised_bank_data", bg: "Обещал банкови данни", de: "Bankdaten versprochen", quote: "Die IBAN wird nachgereicht." }] }
    expect(await filed({ check })).toMatchObject({ text: expect.stringContaining("**⛑️ Върнато с бележки**\n• Обещал банкови данни: „Die IBAN wird nachgereicht.“") })
  })

  it("claims nothing for a call that was not checked", async () => {
    expect(await filed({})).toMatchObject({ text: expect.not.stringContaining("⛑️") })
  })
})
