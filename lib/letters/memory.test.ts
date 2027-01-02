import { describe, expect, it } from "vitest"
import { lessons, REDHEAD_CAUGHT, rememberCatch } from "./memory"
import { checkLetter, mailStamp } from "./redhead"

const today = new Date("2027-01-02T08:00:00Z")

/** The person's audit events, as the case engine keeps them. */
function store() {
  const events: { action: string; metadata: Record<string, unknown> }[] = []
  return {
    events,
    async appendAudit(_caseId: string | null, action: string, metadata: Record<string, unknown> = {}) {
      events.unshift({ action, metadata })
      return { data: null, error: null } as never
    },
    async listMyAudit(actions: readonly string[]) {
      return { data: events.filter((event) => actions.includes(event.action)), error: null } as never
    },
  }
}

describe("RedHead memory", () => {
  it.each([
    ["Напиши, че ще платя до петък.", "Ich zahle bis zum 08.01.2027.", "date"],
    ["Искам разсрочено плащане.", "Ich kann monatlich 50 € zahlen.", "amount"],
    ["Писмо до хазяина за парното.", "Bitte reparieren Sie bis 10.01.2027 die Heizung.", "date"],
  ] as const)("carries a caught mistake into the next case (%s)", async (said, written, kind) => {
    const repository = store()
    expect(await lessons(repository)).toBe("")
    await rememberCatch(repository, "case-1", "mail", checkLetter([written], said, today))
    expect(repository.events).toEqual([{ action: REDHEAD_CAUGHT, metadata: { source: "mail", kinds: [kind] } }])
    expect(await lessons(repository)).toContain(kind === "date" ? "named a date" : "named an amount")
  })

  it("keeps nothing of a text that passed and never keeps the value itself", async () => {
    const repository = store()
    await rememberCatch(repository, null, "letter", checkLetter(["Bitte um 50 € Rückzahlung."], "Искам си 50 евро.", today))
    expect(repository.events).toEqual([])
    await rememberCatch(repository, null, "letter", checkLetter(["77 €"], "нищо", today))
    expect(JSON.stringify(repository.events)).not.toContain("77")
  })

  it("stays silent without a case engine or when it fails", async () => {
    const broken = { appendAudit: () => Promise.reject(new Error("down")), listMyAudit: () => Promise.reject(new Error("down")) }
    await expect(rememberCatch(broken, null, "chat", checkLetter(["99 €"], "", today))).resolves.toBeUndefined()
    await expect(lessons(broken)).resolves.toBe("")
    await expect(lessons(null)).resolves.toBe("")
  })

  it.each([
    ["Отговори, че ще изпратя документите до 15 януари.", "Ich sende die Unterlagen bis zum 15.01.2027."],
    ["Bitte bis 15.01. verschieben", "Bitte verschieben Sie auf den 15. Januar 2027."],
    ["Ще дойда на 3-ти февруари 2027 г.", "Ich komme am 03.02.2027."],
  ])("does not return a day the person gave in their own words (%s)", (said, written) => {
    expect(checkLetter([written], said, today)).toMatchObject({ status: "passed", notes: [] })
  })

  it("stamps an e-mail in the reader's language", () => {
    expect(mailStamp(checkLetter(["50 €"], "без сума", today), "bg")).toBe("⛑️ Върнато с бележки. Провери преди да изпратиш: сума 50 €.")
    expect(mailStamp(checkLetter(["Hallo"], "", today), "de")).toContain("Geprüft")
    expect(mailStamp(undefined, "bg")).toBe("")
  })
})
