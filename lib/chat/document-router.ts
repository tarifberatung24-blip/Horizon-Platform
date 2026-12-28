import type { StoredLetterExplanation } from "@/lib/letters/explanation"
import type { ContractExtractedData } from "@/lib/onboarding/contract-extraction"
import type { SchufaPlan } from "@/lib/schufa/plan"
import { buildFillCard, detectFillProduct, hasFillValues, type FillProduct, type FillRow } from "@/lib/affiliate/fill-card"
import { extractFields } from "@/lib/scanner/field-extraction"
import { detectFormKind, parseFormText, type FormFields, type FormKind } from "@/lib/horizon/forms/form-fields"
import { classifyDocumentText, type DocumentKind } from "./document-kind"
import { classifyExplainResponse, type LetterFailure } from "./letter-turn"

type Json = Record<string, unknown>
const asJson = (value: unknown): Json => (value && typeof value === "object" && !Array.isArray(value) ? (value as Json) : {})
const textOrNull = (value: unknown): string | null => (typeof value === "string" && value.trim() ? value : null)

export type AttachChatDocument = (input: {
  file: File
  caseId: string | null
  kind: "pdf" | "photo"
  serviceId: string | null
  locale: "bg" | "de"
}) => Promise<{ ok: boolean; error?: string | null; caseId?: string }>

/** Scanned values for a partner calculator (Kfz, Strom, Gas); read with local rules, no model call. */
export type FillOffer = { product: FillProduct; rows: FillRow[] }

export type RoutedDocumentData =
  | { type: "letter"; explanation: StoredLetterExplanation; suggestedRecipient: string | null }
  | { type: "contract"; fields: ContractExtractedData; holderName: string | null; holderDiffers: boolean; fill?: FillOffer }
  | { type: "fill"; fill: FillOffer }
  | { type: "schufa"; plan: SchufaPlan }
  /** A wage tax statement or a birth/registration certificate: values read locally for a wizard. */
  | { type: "form"; form: FormKind; fields: FormFields }

export type DocumentRouteOutcome =
  | { ok: true; kind: DocumentKind; caseId: string | null; data: RoutedDocumentData }
  | { ok: false; kind: DocumentKind; caseId: string | null; code: string; failure?: LetterFailure }

export async function routeDocument(input: {
  file: File
  documentId: string
  locale: "bg" | "de"
  caseId?: string | null
  serviceId?: string | null
  kind?: DocumentKind
  attach?: AttachChatDocument
}): Promise<DocumentRouteOutcome> {
  let caseId = input.caseId ?? null
  if (input.attach && !input.kind) {
    try {
      const attached = await input.attach({
        file: input.file,
        caseId,
        kind: input.file.type === "application/pdf" ? "pdf" : "photo",
        serviceId: input.serviceId ?? null,
        locale: input.locale,
      })
      if (attached.ok && typeof attached.caseId === "string") caseId = attached.caseId
    } catch {
      // Attaching is part of the case history; a failure does not block reading the document.
    }
  }

  const preview = input.kind ? null : await previewText(input.documentId)
  const kind = input.kind ?? classifyDocumentText(preview?.text ?? "")
  // A Kfz registration / policy or an energy bill is not a letter to explain: show the
  // fill card for the partner calculator instead. An explicit kind (the customer chose
  // "not this") always wins and skips this path.
  const fill = preview ? buildFillOffer(preview) : null
  // A wage tax statement or a birth/registration certificate is not a letter either:
  // read the values locally and offer the matching wizard, already filled.
  const formKind = preview && !fill ? detectFormKind(preview.text) : null
  if (preview && formKind) {
    const fields = parseFormText(formKind, preview.text)
    if (Object.keys(fields).length > 0) return { ok: true, kind: "other", caseId, data: { type: "form", form: formKind, fields } }
  }
  if (fill && (kind === "other" || kind === "invoice")) {
    return { ok: true, kind, caseId, data: { type: "fill", fill } }
  }
  if (kind === "contract") {
    const outcome = await routeContract(input.documentId, localeOf(input.locale), caseId)
    if (outcome.ok && fill && outcome.data.type === "contract") outcome.data.fill = fill
    return outcome
  }
  if (kind === "schufa") return routeSchufa(input.file, caseId)
  const unread = preview !== null && !preview.text
  const explained = await routeExplain(input.documentId, localeOf(input.locale), kind, caseId, unread)
  // A photo that turned out to be a contract: its text is stored now, so show the contract card.
  if (unread && explained.ok && explained.kind === "contract") {
    const contract = await routeContract(input.documentId, localeOf(input.locale), explained.caseId)
    return contract.ok ? contract : { ...explained, kind: "letter" }
  }
  return explained
}

function localeOf(locale: "bg" | "de"): "bg" | "de" {
  return locale === "de" ? "de" : "bg"
}

type Preview = { text: string; ocrConfidence: number | null }

function buildFillOffer(preview: Preview): FillOffer | null {
  const product = detectFillProduct(preview.text)
  if (!product) return null
  const fields = extractFields([{ pageNo: 1, text: preview.text, confidence: preview.ocrConfidence ?? 1 }])
  const rows = buildFillCard(product, fields, preview.ocrConfidence ?? undefined)
  return hasFillValues(rows) ? { product, rows } : null
}

async function previewText(documentId: string): Promise<Preview> {
  try {
    const response = await fetch("/api/documents/extract", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ documentId, preview: true }),
    })
    const payload = asJson(await response.json().catch(() => null))
    if (!response.ok || payload.status !== "extracted" || typeof payload.text !== "string") return { text: "", ocrConfidence: null }
    return { text: payload.text, ocrConfidence: typeof payload.ocrConfidence === "number" ? payload.ocrConfidence : null }
  } catch {
    return { text: "", ocrConfidence: null }
  }
}

/**
 * `unread`: the quick reading found no text (a photo or a scan), so the kind comes from the text
 * the explainer read with OCR.
 */
async function routeExplain(documentId: string, locale: "bg" | "de", requestedKind: DocumentKind, caseId: string | null, unread = false): Promise<DocumentRouteOutcome> {
  let kind = requestedKind
  try {
    const response = await fetch("/api/documents/explain", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ documentId, locale }),
    })
    const outcome = classifyExplainResponse(response.status, await response.json().catch(() => null))
    if (outcome.kind !== "ready") {
      return { ok: false, kind, caseId, code: outcome.failure, failure: outcome.failure }
    }
    if (unread && outcome.documentKind) kind = outcome.documentKind
    let finalCaseId = caseId
    try {
      const filed = await fetch("/api/horizon/chat/letter", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ documentId, locale, ...(caseId ? { caseId } : {}) }),
      })
      const payload = asJson(await filed.json().catch(() => null))
      if (filed.ok && typeof payload.caseId === "string") finalCaseId = payload.caseId
    } catch {
      // The explanation is already on screen; filing it in the case is best effort.
    }
    return {
      ok: true,
      kind,
      caseId: finalCaseId,
      data: { type: "letter", explanation: outcome.result, suggestedRecipient: outcome.suggestedRecipient },
    }
  } catch {
    return { ok: false, kind, caseId, code: "unavailable", failure: "unavailable" }
  }
}

async function routeContract(documentId: string, locale: "bg" | "de", caseId: string | null): Promise<DocumentRouteOutcome> {
  try {
    const response = await fetch("/api/horizon/onboarding/contract", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ documentId, locale, ...(caseId ? { caseId } : {}) }),
    })
    const payload = asJson(await response.json().catch(() => null))
    if (!response.ok || payload.status !== "ready") {
      return {
        ok: false,
        kind: "contract",
        caseId: typeof payload.caseId === "string" ? payload.caseId : caseId,
        code: typeof payload.code === "string" ? payload.code : "CONTRACT_EXTRACTION_FAILED",
      }
    }
    const fields = asJson(payload.fields)
    return {
      ok: true,
      kind: "contract",
      caseId: typeof payload.caseId === "string" ? payload.caseId : caseId,
      data: {
        type: "contract",
        fields: {
          provider: textOrNull(fields.provider),
          contractNumber: textOrNull(fields.contractNumber),
          customerName: textOrNull(fields.customerName),
          startDate: textOrNull(fields.startDate),
          endDate: textOrNull(fields.endDate),
          noticePeriod: textOrNull(fields.noticePeriod),
          cancellationDeadline: textOrNull(fields.cancellationDeadline),
        },
        holderName: textOrNull(payload.holderName),
        holderDiffers: payload.holderDiffers === true,
      },
    }
  } catch {
    return { ok: false, kind: "contract", caseId, code: "CONTRACT_EXTRACTION_FAILED" }
  }
}

async function routeSchufa(file: File, caseId: string | null): Promise<DocumentRouteOutcome> {
  try {
    const form = new FormData()
    form.append("file", file)
    const extractedResponse = await fetch("/api/schufa/extract", { method: "POST", body: form })
    const extracted = asJson(await extractedResponse.json().catch(() => null))
    if (!extractedResponse.ok || extracted.status !== "extracted" || typeof extracted.text !== "string" || !extracted.text.trim()) {
      const code = extracted.status === "ocr_required" ? "SCHUFA_OCR_REQUIRED"
        : typeof extracted.code === "string" ? extracted.code : "SCHUFA_EXTRACT_FAILED"
      return { ok: false, kind: "schufa", caseId, code }
    }
    const analyzedResponse = await fetch("/api/schufa/analyze", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text: extracted.text }),
    })
    const analyzed = asJson(await analyzedResponse.json().catch(() => null))
    if (!analyzedResponse.ok || !analyzed.plan || typeof analyzed.plan !== "object") {
      return {
        ok: false,
        kind: "schufa",
        caseId,
        code: typeof analyzed.code === "string" ? analyzed.code : "SCHUFA_ANALYZE_FAILED",
      }
    }
    return { ok: true, kind: "schufa", caseId, data: { type: "schufa", plan: analyzed.plan as unknown as SchufaPlan } }
  } catch {
    return { ok: false, kind: "schufa", caseId, code: "SCHUFA_ANALYZE_FAILED" }
  }
}
