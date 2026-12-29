import { describe, expect, it, vi } from "vitest"
import type { CaseEngineRepository } from "@/lib/horizon/case"
import type { PhoneJob } from "./agent-client"
import { previewCall, startCall } from "./service"

/**
 * Three invented cases and what Horizon hands to the phone agent for them. The person writes one
 * sentence; numbers and dates are only in the letters. `services/phone-agent/test/horizon-calls.mjs`
 * places calls with exactly these jobs. The numbers are from the block kept free for films (030 23125).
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

function repository(): CaseEngineRepository {
  const ok = async <T>(data: T) => ({ data, error: null })
  const rows = CASES.map(({ id, title, institution }) => ({ id, title, institution, deadline: null }))
  const letter = (id: string) => CASES.find((item) => item.id === id)!
  return {
    listMine: () => ok(rows),
    getMine: (id: string) => ok(rows.find((row) => row.id === id) ?? null),
    listFacts: () => ok([]),
    listDocumentPages: () => ok([]),
    listMessages: () => ok([]),
    loadLetterMaterial: (id: string) => ok([{ explanation: { senderName: letter(id).institution, subject: letter(id).title, deadline: null, meaning: "" }, text: letter(id).letter }]),
    appendAudit: () => ok({ metadata: {} }),
    addMessage: () => ok({}),
  } as unknown as CaseEngineRepository
}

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
        callId: `${i + 1}`.repeat(8) + "-1111-4111-8111-111111111111",
        caseId: preview.caseId, number: preview.numbers[0], callee: preview.callee,
        task: item.task, callLanguage: "de", locale: "bg", client: item.client,
      })
      expect(started.status).toBe("started")
    }
    expect(jobs.familienkasse.context).toContain("999FK000001")
    expect(JSON.stringify(jobs)).not.toContain("DE89")
    await expect(`${JSON.stringify(jobs, null, 2)}\n`).toMatchFileSnapshot(JOBS)
  })
})
