import { afterEach, describe, expect, it, vi } from "vitest"
import answers from "@/services/phone-agent/test/horizon-results.json"
import type { CaseEngineRepository } from "@/lib/horizon/case"
import { readPhoneCall, type PhoneJob } from "./agent-client"
import { checkCall, listCalls, previewCall, startCall } from "./service"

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
})
