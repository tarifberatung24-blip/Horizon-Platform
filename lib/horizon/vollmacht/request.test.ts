import { describe, expect, it, vi } from "vitest"
import { prepareCaseVollmacht, type CaseVollmachtDeps } from "./case-draft"
import { askVollmacht, listChatVollmachten, vollmachtAskSchema } from "./request"

vi.mock("server-only", () => ({}))

/** The person's cases and audit events, as the case engine keeps them. */
function store() {
  const cases: { id: string; institution: string | null }[] = []
  const events: { caseId: string | null; action: string; metadata: Record<string, unknown>; createdAt: string }[] = []
  return {
    cases,
    events,
    async createCase(input: { institution?: string | null }) {
      cases.push({ id: `case-${cases.length + 1}`, institution: input.institution ?? null })
      return { data: cases.at(-1), error: null } as never
    },
    async appendAudit(caseId: string | null, action: string, metadata: Record<string, unknown> = {}) {
      events.unshift({ caseId, action, metadata, createdAt: "2027-01-01T10:00:00Z" })
      return { data: null, error: null } as never
    },
    async listMyAudit(actions: readonly string[]) {
      return { data: events.filter((event) => actions.includes(event.action)), error: null } as never
    },
    async listAudit(caseId: string) {
      return { data: events.filter((event) => event.caseId === caseId), error: null } as never
    },
    async getMine(id: string) {
      return { data: cases.find((one) => one.id === id) ?? null, error: null } as never
    },
  }
}

const template = { id: "22222222-2222-4222-8222-222222222222", template_key: "vollmacht.fall.de", version: 1, legal_text: "x", authority_scope: ["provider_information"], review_status: "approved", approved_at: "2027-01-01", expires_at: null } as never

describe("a Vollmacht asked for in the chat", () => {
  it.each([
    ["Jobcenter Dortmund", "info@jobcenter.example", "Ivan", "Primerov"],
    ["Familienkasse Nord", "", "Mara", "Testowa"],
    ["AOK Beispielstadt", "kontakt@aok.example", "Petar", "Muster"],
  ])("reaches a draft for %s without any phone call", async (institution, email, firstName, lastName) => {
    const repository = store()
    const made = await askVollmacht(repository, vollmachtAskSchema.parse({ institution, email, locale: "bg" }), () => "11111111-1111-4111-8111-111111111111")
    let saved: { providerName: string; task: string; mail: string } | null = null
    const deps = {
      repository,
      email: "person@example.org",
      template: async () => template,
      existing: async () => null,
      profile: async () => ({ firstName, lastName, street: "Musterweg 1", postalCode: "44135", city: "Dortmund" }),
      save: async ({ input, providerName }: Parameters<CaseVollmachtDeps["save"]>[0]) => {
        saved = { providerName, task: input.customer.taskDescription, mail: input.providerContactEmail ?? "" }
        return { ok: true, id: "d-1", documentReference: "R-1", draftSha256: "x", caseId: made!.caseId }
      },
    } as unknown as CaseVollmachtDeps
    const result = await prepareCaseVollmacht(deps, { caseId: made!.caseId, callId: made!.requestId, locale: "bg", now: new Date("2027-01-02T09:00:00Z") })
    expect(result.state).toBe("ready")
    expect(saved).toMatchObject({ providerName: institution, mail: email })
    expect(saved!.task).not.toContain("telefonisch")
    expect(saved!.task).not.toContain("E-Mail")
  })

  it("keeps one case per office and lists the newest request", async () => {
    const repository = store()
    const ask = (institution: string, id: string) => askVollmacht(repository, { institution, email: "", locale: "de" }, () => id)
    await ask("Jobcenter Bonn", "a")
    await ask("jobcenter bonn", "b")
    await ask("Finanzamt Bonn", "c")
    expect(repository.cases).toHaveLength(2)
    expect((await listChatVollmachten(repository)).map((one) => one.requestId)).toEqual(["c", "b"])
  })

  it("refuses a missing office or a broken address", () => {
    expect(vollmachtAskSchema.safeParse({ institution: "J", email: "", locale: "bg" }).success).toBe(false)
    expect(vollmachtAskSchema.safeParse({ institution: "Jobcenter", email: "not-an-address", locale: "bg" }).success).toBe(false)
  })
})
