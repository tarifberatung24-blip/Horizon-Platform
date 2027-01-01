/**
 * A Vollmacht for one case, prepared when the office asked for one (phone or e-mail) or the person did in the chat.
 *
 * Nothing is invented: name and address come from the profile, the office from the case
 * (else from the number that was rung), the German purpose is a fixed sentence with the
 * day of the call. Without name, address or office no document is written. Nothing is sent.
 */
import { z } from "zod"
import type { CaseEngineRepository } from "@/lib/horizon/case"
import type { CaseAuditEvent } from "@/lib/horizon/case/contract"
import { PHONE_FINISHED, PHONE_REQUESTED } from "@/lib/horizon/phone/job"
import type { Locale } from "@/lib/i18n/dictionaries"
import { CASE_TEMPLATE_KEY, effectiveStatus, type VollmachtStatus } from "./mvp"
import type { SaveDraftResult } from "./save-draft"
import { vollmachtDraftSchema, type VollmachtDraftInput } from "./schema"
import { renderLockedLegalText, type ApprovedTemplate } from "./template"

export { CASE_TEMPLATE_KEY }
export const VALID_MONTHS = 3

export type VollmachtRequest = { email: string; reason: string }
export type ProfileAddress = { firstName: string; lastName: string; street: string; postalCode: string; city: string }
export type MissingField = keyof ProfileAddress | "institution" | "email"

/**
 * A Vollmacht asked for without a call. `mail_vollmacht_requested`: an office's e-mail answer asked,
 * `callId` is then the answer's case message id. `vollmacht_requested`: asked for in the chat, with
 * `requestId`, `institution`, `email` and `reason` on the event.
 */
export const MAIL_VOLLMACHT = "mail_vollmacht_requested"
const OTHER_ASKS: readonly string[] = [MAIL_VOLLMACHT, "vollmacht_requested"]
type AuditEvent = Pick<CaseAuditEvent, "action" | "metadata">
const idOf = ({ metadata }: AuditEvent) => metadata.callId ?? metadata.requestId
const asksIn = (callId: string) => (event: AuditEvent) => (event.action === PHONE_FINISHED || OTHER_ASKS.includes(event.action)) && idOf(event) === callId

/** What the office asked for on that call or in that e-mail: kept on the audit event. */
export function vollmachtRequest(audit: readonly Pick<CaseAuditEvent, "action" | "metadata">[], callId: string): VollmachtRequest | null {
  const finished = audit.find(asksIn(callId))
  // The chat's own event carries the fields itself; the others nest them under `vollmacht`.
  const asked = finished?.action === "vollmacht_requested" ? finished.metadata : finished?.metadata.vollmacht
  if (!asked || typeof asked !== "object") return null
  const { email, reason } = asked as { email?: unknown; reason?: unknown }
  return { email: typeof email === "string" ? email.trim() : "", reason: typeof reason === "string" ? reason.trim() : "" }
}

const germanDate = (date: Date) => new Intl.DateTimeFormat("de-DE", { timeZone: "Europe/Berlin", day: "2-digit", month: "2-digit", year: "numeric" }).format(date)

export function validUntil(now: Date): string {
  const [day, month, year] = germanDate(now).split(".").map(Number)
  // The last day of the target month, when it is shorter than today's day.
  const last = new Date(Date.UTC(year, month + VALID_MONTHS, 0)).getUTCDate()
  return germanDate(new Date(Date.UTC(year, month - 1 + VALID_MONTHS, Math.min(day, last), 12)))
}

export function buildCaseVollmachtInput(material: {
  profile: ProfileAddress
  email: string
  institution: string
  officeEmail: string
  templateId: string
  calledAt: Date
  byMail?: boolean
  byChat?: boolean
  locale: Locale
  now: Date
}): { input: VollmachtDraftInput } | { missing: MissingField[] } {
  const { profile, institution, calledAt, now } = material
  const required: [MissingField, string][] = [
    ["firstName", profile.firstName],
    ["lastName", profile.lastName],
    ["street", profile.street],
    ["postalCode", profile.postalCode],
    ["city", profile.city],
    ["email", material.email],
    ["institution", institution],
  ]
  const missing = required.filter(([, value]) => !value.trim()).map(([field]) => field)
  if (missing.length) return { missing }

  const officeEmail = z.string().trim().email().max(254).safeParse(material.officeEmail).data ?? ""
  const parsed = vollmachtDraftSchema.safeParse({
    locale: material.locale,
    templateId: material.templateId,
    providerCategory: "authorities",
    providerName: institution,
    providerContactEmail: officeEmail,
    representative: { kind: "vzg-consult" },
    customer: {
      firstName: profile.firstName,
      lastName: profile.lastName,
      street: profile.street,
      postalCode: profile.postalCode,
      city: profile.city,
      email: material.email,
      // Asked for in the chat, nobody was phoned or written to yet: the sentence names neither.
      taskDescription: material.byChat
        ? "Auskunft zu meinem laufenden Vorgang bei dieser Stelle."
        : `Auskunft zu meinem laufenden Vorgang, zu dem am ${germanDate(calledAt)} ${material.byMail ? "per E-Mail" : "telefonisch"} angefragt wurde.`,
      expiryDate: validUntil(now),
    },
    authorityScope: ["provider_information"],
  })
  // A value that is there but unusable (a three-digit postal code) is named like a missing one.
  if (!parsed.success) {
    const bad = parsed.error.issues.map((issue) => String(issue.path.at(-1)))
    return { missing: required.map(([field]) => field).filter((field) => bad.includes(field) || (field === "institution" && bad.includes("providerName"))) }
  }
  return { input: parsed.data }
}

export type CaseDocument = { id: string; status: string; expiryDate: string | null; createdAt: string }

export type CaseVollmachtDeps = {
  repository: Pick<CaseEngineRepository, "getMine" | "listAudit">
  /** The approved case template, null while the owner has not approved it. */
  template(): Promise<(ApprovedTemplate & { template_key: string }) | null>
  /** The newest Vollmacht of this case from that template. */
  existing(caseId: string, templateId: string): Promise<CaseDocument | null>
  /** Null when the profile cannot be read. */
  profile(): Promise<ProfileAddress | null>
  email: string
  save(args: { input: VollmachtDraftInput; template: ApprovedTemplate & { template_key: string }; providerName: string; legalText: string; caseId: string }): Promise<SaveDraftResult>
}

export type CaseVollmacht =
  | { state: "none" | "unavailable" }
  | { state: "missing"; request: VollmachtRequest; missing: MissingField[]; profile: ProfileAddress }
  | { state: "ready"; request: VollmachtRequest; documentId: string; status: VollmachtStatus | "unknown"; signatureName: string }

/** The Vollmacht the office asked for on one call: the one already there, else a new draft, else what is missing. */
export async function prepareCaseVollmacht(deps: CaseVollmachtDeps, { caseId, callId, locale, now = new Date() }: { caseId: string; callId: string; locale: Locale; now?: Date }): Promise<CaseVollmacht> {
  const owned = await deps.repository.getMine(caseId)
  if (owned.error || !owned.data) return { state: "none" }
  const audit = (await deps.repository.listAudit(caseId)).data ?? []
  const request = vollmachtRequest(audit, callId)
  if (!request) return { state: "none" }

  const template = await deps.template()
  const profile = await deps.profile()
  if (!template || !profile) return { state: "unavailable" }
  const signatureName = `${profile.firstName} ${profile.lastName}`.trim()

  const existing = await deps.existing(caseId, template.id)
  if (existing) {
    const status = effectiveStatus(existing, now)
    // A revoked or expired one is replaced only when the office asked again after it was made.
    const askedAt = audit.find(asksIn(callId))!.createdAt
    const spent = status === "revoked" || status === "expired"
    if (!spent || new Date(askedAt) <= new Date(existing.createdAt)) return { state: "ready", request, documentId: existing.id, status, signatureName }
  }

  const asked = audit.find((event) => event.action === PHONE_REQUESTED && event.metadata.callId === callId)
  const other = audit.find((event) => OTHER_ASKS.includes(event.action) && idOf(event) === callId)
  const built = buildCaseVollmachtInput({
    profile,
    email: deps.email,
    institution: owned.data.institution?.trim() || String(asked?.metadata.callee ?? other?.metadata.institution ?? other?.metadata.callee ?? "").trim(),
    officeEmail: request.email,
    templateId: template.id,
    calledAt: asked ? new Date(asked.createdAt) : other ? new Date(other.createdAt) : now,
    byMail: other?.action === MAIL_VOLLMACHT,
    byChat: Boolean(other) && other?.action !== MAIL_VOLLMACHT,
    locale,
    now,
  })
  if ("missing" in built) return { state: "missing", request, missing: built.missing, profile }

  let legalText: string
  try {
    legalText = renderLockedLegalText(template, built.input)
  } catch {
    return { state: "unavailable" }
  }
  const saved = await deps.save({ input: built.input, template, providerName: built.input.providerName, legalText, caseId })
  return saved.ok ? { state: "ready", request, documentId: saved.id, status: "draft", signatureName } : { state: "unavailable" }
}
