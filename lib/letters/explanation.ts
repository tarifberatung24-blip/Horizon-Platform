/**
 * "Brief verstehen" — the letter explainer model.
 *
 * Pure and testable: the schema the AI must answer with, the normalization that
 * turns a model answer into something safe to render, the date-only deadline math
 * and the urgency rule. Nothing here calls a provider or reads a database.
 *
 * Two rules are held here:
 *
 * - A deadline is a calendar date (`YYYY-MM-DD`), never a timestamp. Days left are
 *   computed on UTC calendar days, so a date never shifts by one day with the
 *   server's or the browser's time zone (playbook: "Date-only deadlines").
 * - Urgency is never lower than the deadline says: a near or missed deadline is
 *   "high" even when the model said otherwise.
 */

import { z } from "zod"
import { completeLegalBasis, repairLawBookNumerals } from "./legal-basis"
import { checkLetter, type LetterCheck } from "./redhead"

export const LETTER_EXPLANATION_KIND = "letter_explanation"
export const LETTER_EXPLANATION_VERSION = 1

export const SENDER_TYPES = [
  "authority",
  "tax_office",
  "jobcenter",
  "family_benefits",
  "health_insurance",
  "pension",
  "employer",
  "landlord",
  "energy_provider",
  "telecom",
  "insurance",
  "bank",
  "debt_collector",
  "court",
  "other",
] as const

export type SenderType = (typeof SENDER_TYPES)[number]
export type Urgency = "high" | "medium" | "low"
export type LetterLocale = "bg" | "de"

/**
 * What the model must return. Kept free of length/regex constraints so strict
 * JSON-schema providers accept it; limits are enforced in `normalizeLetterExplanation`.
 */
export const letterExplanationModelSchema = z.object({
  senderType: z.enum(SENDER_TYPES),
  senderName: z.string(),
  subject: z.string(),
  meaning: z.string(),
  deadline: z.string(),
  deadlineEvidence: z.string(),
  urgency: z.enum(["high", "medium", "low"]),
  consequences: z.string(),
  /** The law or paragraph, only as the letter cites it; empty when it names none. */
  legalBasis: z.string(),
  /** Realistic choices of the reader (pay, object, ask for more time, get advice). */
  options: z.array(z.string()),
  nextSteps: z.array(z.string()),
  replyNeeded: z.boolean(),
  replyDraftDe: z.string(),
  /** What the German draft says, in the reader's language, so they know what they send. */
  replyMeaning: z.string(),
  confidence: z.number(),
}).strict()

export type LetterExplanationModel = z.infer<typeof letterExplanationModelSchema>

export type LetterExplanation = {
  senderType: SenderType
  senderName: string
  subject: string
  meaning: string
  /** `YYYY-MM-DD` or null when the letter states no unambiguous date. */
  deadline: string | null
  deadlineEvidence: string
  /**
   * Set by the server when no deadline was found but the text holds a date that
   * cannot be one ("95.01.2027"): the photo hid a deadline. The screen then says
   * so instead of "no deadline" and offers to enter the date.
   */
  deadlineUnclear?: boolean
  /** Pages (1-based) of a scanned PDF that could not be read; the deadline may be on them. */
  unreadPages?: number[]
  urgency: Urgency
  consequences: string
  /** Empty when the letter names no law. Older stored rows have none. */
  legalBasis: string
  options: string[]
  nextSteps: string[]
  replyDraftDe: string | null
  /** What the draft says, in the reader's language. Older stored rows have none. */
  replyMeaning?: string
  confidence: number
  /** RedHead: amounts and dates held against the letter. Older stored rows have none. */
  check?: LetterCheck
}

/** What is stored in `document_analysis_results.result`. */
export type StoredLetterExplanation = {
  kind: typeof LETTER_EXPLANATION_KIND
  version: typeof LETTER_EXPLANATION_VERSION
  locale: LetterLocale
  provider: string
  explanation: LetterExplanation
  /**
   * How sure the text reading was (OCR confidence, 1 for a text PDF). Kept so
   * an explanation in another language, made later from the stored text once
   * the photo is gone, carries the same cap. Older rows have none.
   */
  readingConfidence?: number
}

const ISO_DATE = /^(\d{4})-(\d{2})-(\d{2})$/

function clip(value: string, max: number): string {
  const text = value.replace(/\s+/g, " ").trim()
  return text.length > max ? `${text.slice(0, max - 1).trimEnd()}…` : text
}

function clipMultiline(value: string, max: number): string {
  const text = value.replace(/\r\n/g, "\n").replace(/[ \t]+/g, " ").replace(/\n{3,}/g, "\n\n").trim()
  return text.length > max ? `${text.slice(0, max - 1).trimEnd()}…` : text
}

/** A real calendar date in `YYYY-MM-DD`, or null. Rejects `2026-02-30` and free text. */
export function parseIsoDate(value: string | null | undefined): string | null {
  const match = ISO_DATE.exec((value ?? "").trim())
  if (!match) return null
  const [, y, m, d] = match
  const time = Date.UTC(Number(y), Number(m) - 1, Number(d))
  const date = new Date(time)
  if (date.getUTCFullYear() !== Number(y) || date.getUTCMonth() !== Number(m) - 1 || date.getUTCDate() !== Number(d)) return null
  return `${y}-${m}-${d}`
}

/**
 * True when the reading holds a dd.mm.yyyy date that cannot exist (day over 31, month over 12,
 * zero) or one with a letter where a digit belongs ("O5.01.2027"): OCR damaged a date.
 * A "no deadline" answer for such a text must not look like a letter without a deadline.
 */
export function hasUnclearDate(text: string): boolean {
  const confusable = "[0-9OolISB|]"
  for (const m of text.matchAll(new RegExp(`(?<![\\w.])(${confusable}{1,2})\\s?[.,]\\s?(${confusable}{1,2})\\s?[.,]\\s?(2${confusable}{3})(?![\\w])`, "g"))) {
    const parts = [m[1], m[2], m[3]]
    if (parts.some((part) => /\D/.test(part))) return true
    const day = Number(parts[0]), month = Number(parts[1])
    if (day < 1 || day > 31 || month < 1 || month > 12) return true
  }
  return false
}

/** Whole calendar days from `today` (its UTC date) until `deadline`. Negative = missed. */
export function daysUntil(deadline: string, today: Date): number | null {
  const iso = parseIsoDate(deadline)
  if (!iso) return null
  const [y, m, d] = iso.split("-").map(Number)
  const target = Date.UTC(y, m - 1, d)
  const start = Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate())
  return Math.round((target - start) / 86_400_000)
}

const RANK: Record<Urgency, number> = { low: 0, medium: 1, high: 2 }

/** Urgency from the deadline alone: missed or ≤ 7 days → high, ≤ 21 days → medium. */
export function urgencyFromDays(days: number | null): Urgency | null {
  if (days === null) return null
  if (days <= 7) return "high"
  if (days <= 21) return "medium"
  return "low"
}

/** The higher of the model's urgency and the deadline's urgency. */
export function resolveUrgency(modelUrgency: Urgency, days: number | null): Urgency {
  const fromDeadline = urgencyFromDays(days)
  if (!fromDeadline) return modelUrgency
  return RANK[fromDeadline] > RANK[modelUrgency] ? fromDeadline : modelUrgency
}

/**
 * Validate a raw model answer and make it safe to store and render.
 * Returns null when the answer does not match the schema; the caller then shows
 * the fallback instead of half a result.
 */
export function normalizeLetterExplanation(raw: unknown, today: Date = new Date(), letterText = ""): LetterExplanation | null {
  // Answers without `legalBasis`, `options` or `replyMeaning` still count.
  const source = raw && typeof raw === "object" && !Array.isArray(raw) ? { legalBasis: "", options: [], replyMeaning: "", ...raw } : raw
  const parsed = letterExplanationModelSchema.safeParse(source)
  if (!parsed.success) return null
  const value = parsed.data
  const meaning = clipMultiline(value.meaning, 1500)
  const nextSteps = value.nextSteps.map((step) => clip(step, 280)).filter(Boolean).slice(0, 6)
  if (!meaning || nextSteps.length === 0) return null
  const deadline = parseIsoDate(value.deadline)
  // The draft is kept whenever the model wrote one; `replyNeeded` only says whether a reply is required.
  const reply = clipMultiline(value.replyDraftDe, 3000)
  const explanation: LetterExplanation = {
    senderType: value.senderType,
    senderName: clip(value.senderName, 160),
    subject: clip(value.subject, 160),
    meaning,
    deadline,
    deadlineEvidence: deadline ? clip(value.deadlineEvidence, 280) : "",
    urgency: resolveUrgency(value.urgency, deadline ? daysUntil(deadline, today) : null),
    consequences: clipMultiline(value.consequences, 800),
    legalBasis: clip(completeLegalBasis(value.legalBasis, letterText), 300),
    options: value.options.map((option) => clip(option, 280)).filter(Boolean).slice(0, 4),
    nextSteps,
    replyDraftDe: reply || null,
    replyMeaning: reply ? clipMultiline(value.replyMeaning, 800) : "",
    confidence: Math.min(1, Math.max(0, Number.isFinite(value.confidence) ? value.confidence : 0)),
  }
  if (!letterText) return explanation
  const e = explanation
  return { ...explanation, check: checkLetter([e.meaning, e.consequences, ...e.options, ...e.nextSteps, e.replyDraftDe ?? "", e.replyMeaning ?? "", e.deadline ?? ""], letterText, today, { sender: e.senderName, deadline: e.deadline }) }
}

/** Read a stored row back; anything that is not a current explanation is ignored. */
export function readStoredLetterExplanation(result: unknown): StoredLetterExplanation | null {
  if (!result || typeof result !== "object") return null
  const row = result as Partial<StoredLetterExplanation>
  if (row.kind !== LETTER_EXPLANATION_KIND || row.version !== LETTER_EXPLANATION_VERSION) return null
  if (row.locale !== "bg" && row.locale !== "de") return null
  const e = row.explanation as LetterExplanation | undefined
  if (!e || typeof e.meaning !== "string" || !Array.isArray(e.nextSteps) || !SENDER_TYPES.includes(e.senderType)) return null
  if (!["high", "medium", "low"].includes(e.urgency)) return null
  return {
    kind: LETTER_EXPLANATION_KIND,
    version: LETTER_EXPLANATION_VERSION,
    locale: row.locale,
    provider: typeof row.provider === "string" ? row.provider : "ai",
    explanation: {
      ...e,
      deadline: parseIsoDate(e.deadline),
      legalBasis: typeof e.legalBasis === "string" ? repairLawBookNumerals(e.legalBasis) : "",
      replyMeaning: typeof e.replyMeaning === "string" ? e.replyMeaning : "",
      options: Array.isArray(e.options) ? e.options.filter((option): option is string => typeof option === "string") : [],
    },
    ...(typeof row.readingConfidence === "number" && row.readingConfidence >= 0 && row.readingConfidence <= 1
      ? { readingConfidence: row.readingConfidence }
      : {}),
  }
}

export const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
