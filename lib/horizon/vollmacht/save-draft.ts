import "server-only"
import type { SupabaseClient } from "@supabase/supabase-js"
import { CaseEngineRepository } from "@/lib/horizon/case/repository"
import { createRepresentativeSnapshot } from "./representatives"
import type { VollmachtDraftInput } from "./schema"
import { vollmachtStoragePath } from "./storage-path"
import { createVollmachtPdf, sha256 } from "./template"

export type SaveDraftResult =
  | { ok: true; id: string; documentReference: string; draftSha256: string; caseId: string }
  | { ok: false; code: "INVALID_REPRESENTATIVE" | "VOLLMACHT_CASE_UNAVAILABLE" | "VOLLMACHT_SAVE_FAILED" | "VOLLMACHT_PDF_STORAGE_FAILED" | "VOLLMACHT_AUDIT_FAILED" }

/** Writes a draft: PDF, document row, private file and audit event. Reads and files go through the owner's session. */
export async function saveVollmachtDraft({ supabase, serviceDb, userId, input, template, providerName, legalText, caseId: existingCaseId }: {
  supabase: SupabaseClient
  serviceDb: SupabaseClient
  userId: string
  input: VollmachtDraftInput
  template: { id: string; template_key: string; version: number }
  providerName: string
  legalText: string
  /** The case the draft belongs to. Without one a new case is opened. */
  caseId?: string
}): Promise<SaveDraftResult> {
  const representative = createRepresentativeSnapshot(input.representative)
  if (!representative) return { ok: false, code: "INVALID_REPRESENTATIVE" }
  const id = crypto.randomUUID()
  const documentReference = `HZN-${id.slice(0, 8).toUpperCase()}`
  const customerIdentifiers = [
    ["Kundennummer", input.customer.customerNumber],
    ["Vertragsnummer", input.customer.contractNumber],
    ["Zählernummer", input.customer.meterNumber],
    ["MaLo-ID", input.customer.maloId],
    ["Versichertennummer / Kindergeldnummer", input.customer.insuranceNumber],
    ...input.customer.additionalIdentifiers.map((identifier) => [identifier.label, identifier.value]),
  ].flatMap(([label, value]) => value ? [{ label: String(label), value: String(value) }] : [])
  const documentBytes = await createVollmachtPdf({
    title: "Vollmacht",
    isDraft: true,
    provider: providerName,
    customerName: `${input.customer.firstName} ${input.customer.lastName}`,
    customerAddress: `${input.customer.street}, ${input.customer.postalCode} ${input.customer.city}`,
    customerEmail: input.customer.email,
    birthDate: input.customer.birthDate || undefined,
    customerIdentifiers,
    representativeName: representative.name,
    representativeOrganization: representative.organization,
    representativeAddress: representative.address,
    representativeEmail: representative.email,
    representativePhone: representative.phone,
    legalText,
    documentReference,
  })
  const draftHash = sha256(documentBytes)
  // An existing case is only linked, never removed again; a case opened here goes with a failed draft.
  const cases = new CaseEngineRepository(supabase, userId)
  const createdCase = existingCaseId ? await cases.getMine(existingCaseId) : await cases.createCase({
    title: `Vollmacht: ${providerName}`.slice(0, 200),
    module: "general",
    intent: "document_request",
    uiLocale: input.locale,
    conversationLocale: input.locale,
    institution: providerName,
  })
  if (createdCase.error || !createdCase.data) return { ok: false, code: "VOLLMACHT_CASE_UNAVAILABLE" }
  const caseId = createdCase.data.id
  const dropCase = async () => {
    if (!existingCaseId) await serviceDb.from("cases").delete().eq("id", caseId).eq("owner_id", userId)
  }
  const storagePath = vollmachtStoragePath({ userId: userId, caseId, documentId: id, artifact: "draft" })

  const documentRow = {
    id,
    document_reference: documentReference,
    user_id: userId,
    case_id: caseId,
    provider_id: input.providerId,
    template_id: template.id,
    template_version: template.version,
    provider_category: input.providerCategory,
    provider_name: providerName,
    provider_contact_email: input.providerContactEmail || null,
    representative_snapshot: representative,
    customer_data: { ...input.customer, mandatePurpose: input.mandatePurpose ?? "auskunft" },
    mandate_purpose: input.mandatePurpose ?? "auskunft",
    organization_id: createdCase.data.organizationId ?? null,
    authority_scope: input.authorityScope,
    draft_sha256: draftHash,
    storage_path: storagePath,
  }
  let { error: insertError } = await serviceDb.from("vollmacht_documents").insert(documentRow)
  if (insertError && (insertError.code === "42703" || insertError.code === "PGRST204")) {
    const fallbackRow: Record<string, unknown> = { ...documentRow }
    delete fallbackRow.mandate_purpose
    delete fallbackRow.organization_id
    const fallback = await serviceDb.from("vollmacht_documents").insert(fallbackRow)
    insertError = fallback.error
  }
  if (insertError) {
    await dropCase()
    return { ok: false, code: "VOLLMACHT_SAVE_FAILED" }
  }

  const { error: uploadError } = await supabase.storage.from("generated-documents").upload(storagePath, documentBytes, { contentType: "application/pdf", upsert: false })
  if (uploadError) {
    await serviceDb.from("vollmacht_documents").delete().eq("id", id).eq("user_id", userId)
    await dropCase()
    return { ok: false, code: "VOLLMACHT_PDF_STORAGE_FAILED" }
  }

  const { error: eventError } = await serviceDb.from("vollmacht_events").insert({
    document_id: id,
    user_id: userId,
    event_type: "created",
    event_data: { templateKey: template.template_key, version: template.version, draftSha256: draftHash },
  })
  if (eventError) {
    await serviceDb.storage.from("generated-documents").remove([storagePath])
    await serviceDb.from("vollmacht_documents").delete().eq("id", id).eq("user_id", userId)
    await dropCase()
    return { ok: false, code: "VOLLMACHT_AUDIT_FAILED" }
  }

  return { ok: true, id, documentReference, draftSha256: draftHash, caseId }
}
