import { readFileSync } from "node:fs"
import { join } from "node:path"
import { describe, expect, it, vi } from "vitest"

vi.mock("server-only", () => ({}))

import { buildCaseVollmachtInput, CASE_TEMPLATE_KEY, prepareCaseVollmacht, validUntil, vollmachtRequest, type CaseVollmachtDeps, type ProfileAddress } from "./case-draft"
import { createVollmachtPdf, renderLockedLegalText, type ApprovedTemplate } from "./template"

const CALL = "11111111-1111-4111-8111-111111111111"
const NOW = new Date("2027-01-01T10:00:00Z")
const sql = (name: string) => readFileSync(join(process.cwd(), "supabase", name), "utf8")
const legalText = sql("migrations/20270101120100_vollmacht_case_template.sql").split("$text$")[1]
const template: ApprovedTemplate = { id: "22222222-2222-4222-8222-222222222222", template_key: CASE_TEMPLATE_KEY, version: 1, legal_text: legalText, authority_scope: ["provider_information"], review_status: "approved", approved_at: "2027-01-01", expires_at: null }
const profile: ProfileAddress = { firstName: "Иван", lastName: "Примеров", street: "Musterweg 1", postalCode: "66111", city: "Saarbrücken" }
const material = { profile, email: "ivan@example.com", institution: "Jobcenter Muster", officeEmail: "post@example.com", templateId: template.id, calledAt: NOW, locale: "bg" as const, now: NOW }
const audit = [
  { action: "phone_call_requested", metadata: { callId: CALL, callee: "Jobcenter Muster" }, createdAt: "2026-12-30T09:00:00Z" },
  { action: "phone_call_finished", metadata: { callId: CALL, vollmacht: { email: "post@example.com", reason: "Без пълномощно не дава сведения." } }, createdAt: "2026-12-30T09:10:00Z" },
]

function deps(over: Partial<CaseVollmachtDeps> = {}, events: unknown[] = audit) {
  const save = vi.fn(async () => ({ ok: true as const, id: "d1", documentReference: "HZN-1", draftSha256: "a".repeat(64), caseId: "c1" }))
  const repository = { getMine: async () => ({ data: { id: "c1", institution: "" }, error: null }), listAudit: async () => ({ data: events, error: null }) }
  const all: CaseVollmachtDeps = { repository: repository as never, template: async () => template, existing: async () => null, profile: async () => profile, email: "ivan@example.com", save, ...over }
  return { all, save }
}
const run = (all: CaseVollmachtDeps) => prepareCaseVollmacht(all, { caseId: "c1", callId: CALL, locale: "bg", now: NOW })

describe("the office's request", () => {
  it("is read from the finished call only", () => {
    expect(vollmachtRequest(audit, CALL)).toEqual({ email: "post@example.com", reason: "Без пълномощно не дава сведения." })
    expect(vollmachtRequest(audit, "other")).toBeNull()
    expect(vollmachtRequest([{ action: "phone_call_finished", metadata: { callId: CALL } }], CALL)).toBeNull()
  })
})

describe("the case document", () => {
  it("states office, purpose of this case, end date and date of signing", () => {
    const built = buildCaseVollmachtInput(material)
    if (!("input" in built)) throw new Error("expected input")
    const text = renderLockedLegalText(template, built.input)
    expect(text).toContain("gegenüber Jobcenter Muster ausschließlich")
    expect(text).toContain("am 01.01.2027 telefonisch")
    expect(text).toContain("gilt bis zum 01.04.2027")
    expect(text).toContain("Musterweg 1, 66111 Saarbrücken")
    expect(text).toContain("[wird bei der Unterschrift eingetragen]")
    expect(text).not.toContain("{{")
  })

  it("names each missing or unusable field and writes nothing for it", () => {
    for (const key of ["firstName", "lastName", "street", "postalCode", "city"] as const) {
      expect(buildCaseVollmachtInput({ ...material, profile: { ...profile, [key]: " " } })).toEqual({ missing: [key] })
    }
    expect(buildCaseVollmachtInput({ ...material, institution: "" })).toEqual({ missing: ["institution"] })
    expect(buildCaseVollmachtInput({ ...material, profile: { ...profile, postalCode: "661" } })).toEqual({ missing: ["postalCode"] })
  })

  it("drops an office address that is not an email", () => {
    const built = buildCaseVollmachtInput({ ...material, officeEmail: "post at example" })
    expect("input" in built && built.input.providerContactEmail).toBe("")
  })

  it("ends three months later, also from the end of a month", () => {
    expect(validUntil(new Date("2026-11-30T12:00:00Z"))).toBe("28.02.2027")
    expect(validUntil(new Date("2026-12-31T23:30:00Z"))).toBe("01.04.2027")
  })

  it("renders as a PDF with Cyrillic names", async () => {
    const bytes = await createVollmachtPdf({ title: "Vollmacht", isDraft: true, provider: "Jobcenter Muster", customerName: "Иван Примеров", customerAddress: "Musterweg 1", customerEmail: "ivan@example.com", customerIdentifiers: [], representativeName: "VZG", representativeOrganization: null, representativeAddress: "x", representativeEmail: "x@example.com", representativePhone: "0", legalText, documentReference: "HZN-1" })
    expect(Buffer.from(bytes.slice(0, 5)).toString()).toBe("%PDF-")
  })
})

describe("preparing it", () => {
  it("writes one draft on the case of the call", async () => {
    const { all, save } = deps()
    expect(await run(all)).toMatchObject({ state: "ready", status: "draft", documentId: "d1", signatureName: "Иван Примеров" })
    expect(save).toHaveBeenCalledWith(expect.objectContaining({ caseId: "c1", providerName: "Jobcenter Muster" }))
  })

  it("shows what is missing and saves nothing", async () => {
    const { all, save } = deps({ profile: async () => ({ ...profile, street: "", city: "" }) })
    expect(await run(all)).toMatchObject({ state: "missing", missing: ["street", "city"] })
    expect(save).not.toHaveBeenCalled()
  })

  it("does not write a second one, also not after signing, expiry or revocation", async () => {
    for (const [status, expiryDate, shown] of [["draft", null, "draft"], ["signed", "01.04.2027", "signed"], ["signed", "01.12.2026", "expired"], ["revoked", null, "revoked"]] as const) {
      const { all, save } = deps({ existing: async () => ({ id: "d0", status, expiryDate, createdAt: "2027-01-01T00:00:00Z" }) })
      expect(await run(all)).toMatchObject({ state: "ready", documentId: "d0", status: shown })
      expect(save).not.toHaveBeenCalled()
    }
  })

  it("writes a new one when the office asks again after a revocation", async () => {
    const { all, save } = deps({ existing: async () => ({ id: "d0", status: "revoked", expiryDate: null, createdAt: "2026-12-01T00:00:00Z" }) })
    expect(await run(all)).toMatchObject({ state: "ready", documentId: "d1", status: "draft" })
    expect(save).toHaveBeenCalledTimes(1)
  })

  it("does nothing when no Vollmacht was asked for or the case is not the person's", async () => {
    const quiet = deps({}, [audit[0]])
    expect(await run(quiet.all)).toEqual({ state: "none" })
    const foreign = deps({ repository: { getMine: async () => ({ data: null, error: null }), listAudit: async () => ({ data: audit, error: null }) } as never })
    expect(await run(foreign.all)).toEqual({ state: "none" })
    expect(quiet.save).not.toHaveBeenCalled()
    expect(foreign.save).not.toHaveBeenCalled()
  })

  it("is unavailable without the approved template, the profile columns or a stored draft", async () => {
    expect(await run(deps({ template: async () => null }).all)).toEqual({ state: "unavailable" })
    expect(await run(deps({ profile: async () => null }).all)).toEqual({ state: "unavailable" })
    expect(await run(deps({ save: async () => ({ ok: false, code: "VOLLMACHT_SAVE_FAILED" }) }).all)).toEqual({ state: "unavailable" })
  })
})

describe("the prepared migrations", () => {
  it("add only, and come with rollbacks", () => {
    const address = sql("migrations/20270101120000_profiles_address.sql")
    for (const column of ["street", "postal_code", "city"]) expect(address).toContain(`add column if not exists ${column} text`)
    expect(address).toContain("grant update (street, postal_code, city) on public.profiles to authenticated")
    expect(address).not.toMatch(/drop column|delete from/i)
    expect(sql("rollback/20270101120000_profiles_address.rollback.sql")).toContain("drop column if exists street")
    expect(sql("rollback/20270101120100_vollmacht_case_template.rollback.sql")).toContain("'retired'")
  })
})
