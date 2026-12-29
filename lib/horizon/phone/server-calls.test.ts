import { afterEach, describe, expect, it, vi } from "vitest"
import answers from "@/services/phone-agent/test/horizon-results.json"
import type { CaseEngineRepository } from "@/lib/horizon/case"
import { readPhoneCall, readTimeoutMs, sendPhoneJob, type PhoneJob } from "./agent-client"
import { checkCall, isOpenCall, listCalls, previewCall, startCall } from "./service"

vi.mock("server-only", () => ({}))

/**
 * Three invented cases and what Horizon hands to the phone agent for them. The person writes one
 * sentence; numbers and dates are only in the letters. `services/phone-agent/test/horizon-calls.mjs`
 * places calls with exactly these jobs; `horizon-results.json` is what the agent answered after one such round. The numbers are from the block kept free for films (030 23125).
 */
const JOBS = "../../../services/phone-agent/test/horizon-jobs.json"

const CASES = [
  {
    id: "familienkasse", title: "Kindergeld November", institution: "Familienkasse Musterstadt", client: "Елена Тестова",
    task: "Обади се на Familienkasse и питай защо още не е платено детското за ноември и какво трябва да направя.",
    letter: "Familienkasse Musterstadt\nTelefon: 030 23125103\nKindergeldnummer: 999FK000001\n\nBescheid vom 2. Oktober 2026\n\nSehr geehrte Frau Testova,\nIhr Antrag auf Kindergeld ist bewilligt. Sie erhalten ab Oktober 2026 monatlich 259,00 Euro auf das Konto DE89 3704 0044 0532 0130 00.",
  },
  {
    id: "strom", title: "Jahresabrechnung Strom", institution: "Muster Energie", client: "Стоян Пробов",
    task: "Обади се на Muster Energie и питай кога ще ми върнат парите от годишната сметка.",
    letter: "Muster Energie\nServicenummer: 030 23125104\nKundennummer: 5550042\n\nJahresabrechnung vom 1. Dezember 2026\n\nSehr geehrter Herr Probov,\nIhr Guthaben beträgt 130,00 Euro.",
  },
  {
    id: "inkasso", title: "Mahnung Muster Inkasso", institution: "Muster Inkasso GmbH", client: "Иван Примеров",
    task: "Обади се на Muster Inkasso, питай за какво е дългът и поискай разсрочване, най-много 60 евро на месец.",
    letter: "Muster Inkasso GmbH\nTel.: 030 23125101, Fax: 030 23125199\nAktenzeichen: 77-1234\n\n15. Dezember 2026\n\nSehr geehrter Herr Primerov,\nwir fordern Sie auf, 480,00 Euro bis zum 15. Januar 2027 zu zahlen.",
  },
] as const

type Row = Record<string, unknown> & { caseId: string; idempotencyKey: string }

function repository(): CaseEngineRepository {
  const audit: Row[] = []
  const messages: Row[] = []
  const once = (table: Row[], row: Row) => {
    const old = table.find((item) => item.idempotencyKey === row.idempotencyKey)
    if (!old) table.push(row)
    return ok(old ?? row)
  }
  const ok = async <T>(data: T) => ({ data, error: null })
  const rows = CASES.map(({ id, title, institution }) => ({ id, title, institution, deadline: null }))
  const letter = (id: string) => CASES.find((item) => item.id === id)!
  return {
    listMine: () => ok(rows),
    getMine: (id: string) => ok(rows.find((row) => row.id === id) ?? null),
    listFacts: () => ok([]),
    listDocumentPages: () => ok([]),
    loadLetterMaterial: (id: string) => ok([{ explanation: { senderName: letter(id).institution, subject: letter(id).title, deadline: null, meaning: "" }, text: letter(id).letter }]),
    listMessages: (id: string) => ok(messages.filter((row) => row.caseId === id)),
    listAudit: (id: string) => ok(audit.filter((row) => row.caseId === id)),
    listMyAudit: () => ok([...audit].reverse()),
    listMyMessagesByKey: (prefix: string) => ok(messages.filter((row) => row.idempotencyKey.startsWith(prefix)).reverse()),
    appendAudit: (caseId: string, action: string, metadata: object, { idempotencyKey }: { idempotencyKey: string }) => once(audit, { caseId, action, metadata, idempotencyKey }),
    addMessage: (caseId: string, message: { idempotencyKey: string }) => once(messages, { caseId, createdAt: "2026-12-29T04:00:00Z", ...message }),
  } as unknown as CaseEngineRepository
}

const callIdOf = (i: number) => `${i + 1}`.repeat(8) + "-1111-4111-8111-111111111111"

afterEach(() => {
  vi.unstubAllEnvs()
  vi.unstubAllGlobals()
})

describe("a call for any case", () => {
  it("finds the case, the office and the number, and hands over what the letter says", async () => {
    const jobs: Record<string, PhoneJob> = {}
    const send = vi.fn(async (job: PhoneJob) => {
      jobs[CASES[send.mock.calls.length - 1].id] = job
      return "started" as const
    })
    for (const [i, item] of CASES.entries()) {
      const preview = await previewCall(repository(), { task: item.task })
      expect(preview).toMatchObject({ caseId: item.id, callee: item.institution })
      const started = await startCall(repository(), { send, read: vi.fn() }, {
        callId: callIdOf(i),
        caseId: preview.caseId, number: preview.numbers[0], callee: preview.callee,
        task: item.task, callLanguage: "de", locale: "bg", client: item.client,
      })
      expect(started.status).toBe("started")
    }
    expect(jobs.familienkasse.context).toContain("999FK000001")
    expect(JSON.stringify(jobs)).not.toContain("DE89")
    await expect(`${JSON.stringify(jobs, null, 2)}\n`).toMatchFileSnapshot(JOBS)
  })
  it("files what the agent answered in the right case, once, in the person's language", async () => {
    vi.stubEnv("PHONE_AGENT_URL", "http://agent.test")
    vi.stubEnv("PHONE_AGENT_TOKEN", "test")
    vi.stubEnv("HORIZON_PHONE_CALLS_ENABLED", "true")
    vi.stubGlobal("fetch", async (url: string) => Response.json(answers[CASES.find((_, i) => url.endsWith(`/calls/${callIdOf(i)}`))!.id]))
    const repo = repository()
    const agent = { send: async () => "started" as const, read: readPhoneCall }
    for (const [i, item] of CASES.entries()) {
      const { numbers } = await previewCall(repo, { task: item.task })
      await startCall(repo, agent, { callId: callIdOf(i), caseId: item.id, number: numbers[0], callee: item.institution, task: item.task, callLanguage: "de", locale: "bg", client: item.client })
    }
    expect((await listCalls(repo)).pending).toHaveLength(3)

    for (const [i, item] of CASES.entries()) {
      const { report } = answers[item.id]
      const seen = await checkCall(repo, agent, item.id, callIdOf(i))
      expect(seen).toMatchObject({ state: "done", filedNow: true, recording: report.recording, retold: report.retold, reminderSaved: null })
      expect(await checkCall(repo, agent, item.id, callIdOf(i))).toMatchObject({ state: "done", filedNow: false })
      const filed = ((await repo.listMessages(item.id)).data ?? []).filter((message) => message.role === "assistant")
      expect(filed).toHaveLength(1)
      for (const part of [`**Разговор с ${item.institution}**`, "Част от въпросите остават отворени.", report.summary, ...report.clarified, ...report.open]) expect(filed[0].content).toContain(part)
    }
    const { pending, reports } = await listCalls(repo)
    expect(pending).toEqual([])
    expect(reports.map((view) => [view.caseId, view.callee])).toEqual(CASES.map((item) => [item.id, item.institution]).reverse())
  })

  it("gives up on a call past the cap and on a server that is down, without breaking the poll", async () => {
    vi.stubEnv("PHONE_AGENT_URL", "http://agent.test")
    vi.stubEnv("PHONE_AGENT_TOKEN", "test")
    vi.stubEnv("HORIZON_PHONE_CALLS_ENABLED", "true")
    vi.stubEnv("PHONE_AGENT_READ_TIMEOUT_MS", "50")
    // The server is down: every read fails, and a hung read times out.
    vi.stubGlobal("fetch", (_url: string, init?: RequestInit) => new Promise((_resolve, reject) => {
      init?.signal?.addEventListener("abort", () => reject(new Error("aborted")))
    }))
    const repo = repository()
    const agent = { send: async () => "started" as const, read: readPhoneCall }
    const { numbers } = await previewCall(repo, { task: CASES[2].task })
    await startCall(repo, agent, { callId: callIdOf(2), caseId: CASES[2].id, number: numbers[0], callee: CASES[2].institution, task: CASES[2].task, callLanguage: "de", locale: "bg", client: CASES[2].client })

    // While the call is young, an unreachable server keeps it open and the poll goes on.
    expect(await checkCall(repo, agent, CASES[2].id, callIdOf(2))).toEqual({ state: "unreachable" })
    expect(await checkCall(repo, agent, CASES[2].id, callIdOf(2))).toEqual({ state: "unreachable" })

    // Past the cap it is closed as failed, once, with the reason in the audit — no more reads.
    const started = ((await repo.listAudit(CASES[2].id)).data ?? []).find((event) => event.action === "phone_call_requested")!
    started.createdAt = new Date(Date.now() - 16 * 60_000).toISOString()
    expect(await checkCall(repo, agent, CASES[2].id, callIdOf(2))).toEqual({ state: "failed" })
    expect(await checkCall(repo, agent, CASES[2].id, callIdOf(2))).toEqual({ state: "failed" })
    const gaveUp = ((await repo.listAudit(CASES[2].id)).data ?? []).filter((event) => event.action === "phone_call_gave_up")
    expect(gaveUp).toHaveLength(1)
    expect(gaveUp[0].metadata).toMatchObject({ callId: callIdOf(2), reason: "cap_exceeded" })
    expect((await listCalls(repo)).pending).toEqual([])

    // The timeout is configurable and defaults to 5 seconds.
    vi.stubEnv("PHONE_AGENT_READ_TIMEOUT_MS", "")
    expect(readTimeoutMs()).toBe(5_000)
    vi.stubEnv("PHONE_AGENT_READ_TIMEOUT_MS", "1234")
    expect(readTimeoutMs()).toBe(1234)
  })

  it("turns a busy line into an honest message and leaves nothing pending", async () => {
    vi.stubEnv("PHONE_AGENT_URL", "http://agent.test")
    vi.stubEnv("PHONE_AGENT_TOKEN", "test")
    vi.stubEnv("HORIZON_PHONE_CALLS_ENABLED", "true")
    // The agent answers 429 line_busy: the line is full.
    vi.stubGlobal("fetch", async () => Response.json({ error: "line_busy" }, { status: 429 }))
    const repo = repository()
    const agent = { send: sendPhoneJob, read: readPhoneCall }
    const { numbers } = await previewCall(repo, { task: CASES[2].task })
    expect(await startCall(repo, agent, { callId: callIdOf(2), caseId: CASES[2].id, number: numbers[0], callee: CASES[2].institution, task: CASES[2].task, callLanguage: "de", locale: "bg", client: CASES[2].client })).toEqual({ status: "line_busy" })
    // The refused call is closed in the case: no pending call is left behind.
    expect((await listCalls(repo)).pending).toEqual([])
    expect(await isOpenCall(repo, CASES[2].id, callIdOf(2))).toBe(false)
    expect(((await repo.listAudit(CASES[2].id)).data ?? []).map((event) => event.action)).toEqual(["phone_call_requested", "phone_call_finished"])
  })

  it("finishes the call when the server comes back before the cap", async () => {
    vi.stubEnv("PHONE_AGENT_URL", "http://agent.test")
    vi.stubEnv("PHONE_AGENT_TOKEN", "test")
    vi.stubEnv("HORIZON_PHONE_CALLS_ENABLED", "true")
    let down = true
    vi.stubGlobal("fetch", async () => {
      if (down) throw new Error("server down")
      return Response.json(answers.inkasso)
    })
    const repo = repository()
    const agent = { send: async () => "started" as const, read: readPhoneCall }
    const { numbers } = await previewCall(repo, { task: CASES[2].task })
    await startCall(repo, agent, { callId: callIdOf(2), caseId: CASES[2].id, number: numbers[0], callee: CASES[2].institution, task: CASES[2].task, callLanguage: "de", locale: "bg", client: CASES[2].client })
    expect(await checkCall(repo, agent, CASES[2].id, callIdOf(2))).toEqual({ state: "unreachable" })
    down = false
    expect(await checkCall(repo, agent, CASES[2].id, callIdOf(2))).toMatchObject({ state: "done", filedNow: true })
    expect((await listCalls(repo)).pending).toEqual([])
  })
})
