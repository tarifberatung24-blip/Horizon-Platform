import { readFileSync } from "node:fs"
import { join } from "node:path"
import { beforeEach, describe, expect, it, vi } from "vitest"

const state = vi.hoisted(() => ({ tables: {} as Record<string, unknown>, legal: [] as string[], rpc: [] as unknown[], updated: [] as unknown[], rows: 1, gmail: true, sent: [] as unknown[], inserted: [] as string[], audit: [] as unknown[] }))

vi.mock("server-only", () => ({}))
vi.mock("@/lib/horizon/vollmacht/campaign-events", () => ({ writeVollmachtCampaignEvent: async () => {} }))
vi.mock("@/lib/horizon/vollmacht/template", async (original) => {
  const real = await original<typeof import("./template")>()
  return { ...real, createVollmachtPdf: (input: Parameters<typeof real.createVollmachtPdf>[0]) => { state.legal.push(input.legalText); return real.createVollmachtPdf(input) } }
})
const query = (table: string) => {
  const chain = { insert: async () => { state.inserted.push(table); return { error: null } }, select: () => chain, eq: () => chain, in: () => chain, then: (resolve: (v: unknown) => void) => resolve({ data: state.tables[`${table}[]`] ?? [], error: null }), neq: () => chain, order: () => chain, maybeSingle: async () => ({ data: state.tables[table] ?? null, error: null }) }
  return chain
}
vi.mock("@/lib/horizon/case/repository", () => ({ CaseEngineRepository: class { async appendAudit(...args: unknown[]) { state.audit.push(args); return { error: null } } } }))
vi.mock("@/lib/rate-limit", () => ({ checkRateLimit: () => ({ allowed: true }) }))
vi.mock("@/lib/horizon/send/registry", () => ({
  resolveGoogleProvider: async () => { if (!state.gmail) throw new Error("none"); return { send: async (mail: unknown) => { state.sent.push(mail); return { status: "SENT", providerMessageId: "m1", acceptedAt: "2027-01-02T09:00:00Z" } } } },
}))
vi.mock("@/lib/horizon/vollmacht/service-db", () => ({
  createVollmachtServiceDb: () => ({
    from: () => ({ update: () => { const u = { eq: () => u, in: () => u, select: () => u, maybeSingle: async () => ({ data: { id: "d1" }, error: null }), then: (r: (v: unknown) => void) => r({ error: null }) }; return u } }),
    rpc: async (...args: unknown[]) => { state.rpc.push(args); return { error: null } },
    storage: { from: () => ({ remove: async () => ({}) }) },
  }),
}))
vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({
    auth: { getUser: async () => ({ data: { user: { id: "u1", email: "ivan@example.com" } } }) },
    from: (table: string) => table === "profiles"
      ? { update: (values: unknown) => { state.updated.push(values); return { eq: () => ({ select: async () => ({ data: Array(state.rows).fill({ id: "u1" }), error: null }) }) } } }
      : query(table),
    storage: { from: () => ({ download: async () => ({ data: new Blob([draftBytes]), error: null }), upload: async () => ({ error: null }), createSignedUrl: async () => ({ data: { signedUrl: "https://files.example/x" }, error: null }) }) },
  }),
}))

import { GET } from "@/app/api/vollmacht/documents/[id]/route"
import { POST as sign } from "@/app/api/vollmacht/documents/[id]/sign/route"
import { POST as send } from "@/app/api/vollmacht/documents/[id]/send/route"
import { POST as revoke } from "@/app/api/vollmacht/documents/[id]/revoke/route"
import { saveProfileAddress } from "./actions"
import { mandateLine, sentMandate } from "./mandate"
import { sha256 } from "./template"

const draftBytes = new TextEncoder().encode("draft")
const legalText = readFileSync(join(process.cwd(), "supabase/migrations/20270101120100_vollmacht_case_template.sql"), "utf8").split("$text$")[1]
const customer = { firstName: "Иван", lastName: "Примеров", birthDate: "", street: "Musterweg 1", postalCode: "66111", city: "Saarbrücken", email: "ivan@example.com", customerNumber: "", contractNumber: "", meterNumber: "", maloId: "", insuranceNumber: "", propertyAddress: "", taskDescription: "Auskunft.", expiryDate: "01.04.2027", additionalIdentifiers: [] }
const params = { params: Promise.resolve({ id: "d1" }) }
const png = `data:image/png;base64,${Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==", "base64").toString("base64")}`
const press = (signatureName: string) => sign(new Request("http://x", { method: "POST", body: JSON.stringify({ locale: "bg", reviewedSha256: sha256(draftBytes), signatureName, signaturePng: png, consentConfirmed: true, signatureConfirmed: true }) }), params)

beforeEach(() => {
  state.legal = []
  state.rpc = []
  state.updated = []
  state.rows = 1
  state.gmail = true
  state.sent = []
  state.inserted = []
  state.audit = []
  state.tables = {
    vollmacht_templates: { id: "22222222-2222-4222-8222-222222222222", template_key: "vollmacht.fall.de", version: 1, legal_text: legalText, authority_scope: ["provider_information"], review_status: "approved", approved_at: "2027-01-01", expires_at: null },
    vollmacht_documents: { id: "d1", user_id: "u1", case_id: "c1", provider_id: null, template_id: "22222222-2222-4222-8222-222222222222", template_version: 1, provider_category: "authorities", provider_name: "Jobcenter Muster", provider_contact_email: null, representative_snapshot: { kind: "vzg-consult", name: "V", organization: "VZG", address: "x", email: "x@example.com", phone: "015750000" }, customer_data: { ...customer, mandatePurpose: "auskunft" }, authority_scope: ["provider_information"], status: "draft", document_reference: "HZN-1", draft_sha256: sha256(draftBytes), storage_path: "u1/c1/vollmacht/d1/draft.pdf" },
  }
})

describe("the case draft through the existing routes", () => {
  it("is shown with its German text although the purpose is stored beside the customer", async () => {
    const body = await (await GET(new Request("http://x"), params)).json()
    expect(body.document.legalText).toContain("gegenüber Jobcenter Muster ausschließlich")
    expect(body.downloadUrl).toBe("https://files.example/x")
  })

  it("is signed without the generic purpose line and without sending anything", async () => {
    const response = await press("Иван Примеров")
    expect(response.status).toBe(200)
    expect(state.legal[0]).toContain("gilt bis zum 01.04.2027")
    expect(state.legal[0]).not.toContain("Zweck:")
    expect(state.rpc.map((call) => (call as unknown[])[0])).toEqual(["complete_vollmacht_signature"])
  })

  it("is not signed under another name", async () => {
    expect((await press("Петър Петров")).status).toBe(400)
    expect(state.rpc).toEqual([])
  })
})

describe("the missing name and address", () => {
  const values = { firstName: "Иван", lastName: "Примеров", street: "Musterweg 1", postalCode: "66111", city: "Saarbrücken" }

  it("are saved to the person's own profile", async () => {
    expect(await saveProfileAddress(values)).toEqual({ ok: true })
    expect(state.updated).toEqual([{ first_name: "Иван", last_name: "Примеров", street: "Musterweg 1", postal_code: "66111", city: "Saarbrücken" }])
  })

  it("are refused when unusable, and reported when no profile row took them", async () => {
    expect(await saveProfileAddress({ ...values, postalCode: "661" })).toEqual({ ok: false })
    expect(state.updated).toEqual([])
    state.rows = 0
    expect(await saveProfileAddress(values)).toEqual({ ok: false })
  })
})

describe("sending the signed case Vollmacht", () => {
  const mail = { locale: "bg", recipientEmail: "owner@example.com", subject: "Vollmacht HZN-1", body: "Im Anhang die Vollmacht.", recipientConfirmed: true, sendConfirmed: true }
  const post = (body: object = mail) => send(new Request("http://x", { method: "POST", body: JSON.stringify(body) }), params)
  const signedDoc = (over: object = {}) => {
    state.tables.vollmacht_documents = { ...(state.tables.vollmacht_documents as object), status: "signed", send_status: "not_sent", document_sha256: sha256(draftBytes), ...over }
    state.tables.user_email_connections = { email: "ivan@example.com" }
  }

  it("goes to the address the person confirmed, with the PDF, and is noted on the case", async () => {
    signedDoc()
    expect((await post()).status).toBe(200)
    expect(state.sent).toEqual([expect.objectContaining({ to: "owner@example.com", attachments: [expect.objectContaining({ filename: "HZN-1.pdf" })] })])
    expect(state.inserted).toEqual([])
    expect(state.audit).toEqual([["c1", "vollmacht_sent", expect.objectContaining({ documentId: "d1", templateVersion: 1, sentAt: "2027-01-02T09:00:00Z" }), { idempotencyKey: "vollmacht-sent:d1" }]])
  })

  it("is not sent unsigned, expired, revoked or without Gmail", async () => {
    signedDoc({ status: "draft" })
    expect((await post()).status).toBe(409)
    signedDoc({ status: "revoked" })
    expect((await post()).status).toBe(409)
    signedDoc({ customer_data: { ...customer, expiryDate: "01.01.2020" } })
    expect(await (await post()).json()).toEqual({ code: "VOLLMACHT_EXPIRED" })
    signedDoc({ customer_data: customer })
    state.gmail = false
    expect((await post()).status).toBe(503)
    expect(state.sent).toEqual([])
    expect(state.audit).toEqual([])
  })

  it("still needs the source of the address for other documents", async () => {
    signedDoc()
    state.tables.vollmacht_templates = { template_key: "vollmacht.energie.de" }
    expect((await post()).status).toBe(400)
    expect(state.sent).toEqual([])
  })
})

describe("the Vollmacht the consultant may rely on", () => {
  const row = { status: "signed", send_status: "sent", send_recipient: "post@example.com", send_outcome_at: "2027-01-02T09:00:00Z", document_reference: "HZN-1", customer_data: { expiryDate: "01.04.2027" } }
  const lookup = async (rows: object[]) => {
    state.tables["vollmacht_templates[]"] = [{ id: "t1" }]
    state.tables["vollmacht_documents[]"] = rows
    const { createClient } = await import("@/lib/supabase/server")
    return sentMandate((await createClient()) as never, "u1", "c1", new Date("2027-01-03T00:00:00Z"))
  }

  it("is a signed, sent one that is neither revoked nor expired", async () => {
    const found = await lookup([row])
    expect(mandateLine(found!)).toBe("Vollmacht verschickt: unterschrieben und am 02.01.2027 per E-Mail an post@example.com geschickt (Referenz HZN-1).")
    expect(await lookup([{ ...row, status: "revoked" }])).toBeNull()
    expect(await lookup([{ ...row, customer_data: { expiryDate: "01.01.2027" } }])).toBeNull()
    expect(await lookup([])).toBeNull()
  })
})

describe("revoking", () => {
  const post = () => revoke(new Request("http://x", { method: "POST" }), params)

  it("revokes a signed Vollmacht and leaves a draft alone", async () => {
    expect((await post()).status).toBe(409)
    expect(state.rpc).toEqual([])
    state.tables.vollmacht_documents = { ...(state.tables.vollmacht_documents as object), status: "signed" }
    expect(await (await post()).json()).toEqual({ status: "revoked", noticeSent: false })
    expect(state.rpc.map((call) => (call as unknown[])[0])).toEqual(["revoke_vollmacht_as_actor"])
  })
})
