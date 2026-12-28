/**
 * The phone consultant's side of a case: what the person asked for, which case it
 * belongs to, which number to ring and what the consultant may know. Pure: it calls
 * nothing and stores nothing.
 *
 * The consultant works for every case, so nothing here depends on the case's module.
 */
import type { Case, CaseAuditEvent, CaseMessage, ExtractedFact } from "@/lib/horizon/case/contract"
import type { CaseLetterMaterial } from "@/lib/horizon/case/repository/context"

export const CALL_LANGUAGES = ["de", "bg", "ru", "pl", "ro", "en"] as const
export type CallLanguage = (typeof CALL_LANGUAGES)[number]

export const PHONE_REQUESTED = "phone_call_requested"
export const PHONE_FINISHED = "phone_call_finished"
/** Marks the case message that carries a call's report; followed by the call id. */
export const PHONE_REPORT_KEY = "phone-report:"

export type PendingCall = { callId: string; callee: string }
/** `retold`: the whole talk can also be heard in the person's own language. */
export type PhoneReportView = { callId: string; text: string; recording: boolean; retold: boolean }

/** Calls the person said yes to that have no result yet. */
export function openPhoneCalls(audit: readonly Pick<CaseAuditEvent, "action" | "metadata">[]): (PendingCall & { locale: "bg" | "de" })[] {
  const finished = new Set(audit.filter((event) => event.action === PHONE_FINISHED).map((event) => event.metadata.callId))
  return audit
    .filter((event) => event.action === PHONE_REQUESTED && typeof event.metadata.callId === "string" && !finished.has(event.metadata.callId))
    .map(({ metadata }) => ({ callId: String(metadata.callId), callee: String(metadata.callee ?? ""), locale: metadata.locale === "de" ? "de" : "bg" }))
}

export const phoneReportKey = (callId: string, sound: { recording: boolean; retold: boolean }) =>
  `${PHONE_REPORT_KEY}${callId}${sound.recording ? ":recorded" : ""}${sound.retold ? ":retold" : ""}`

/** The report a case message carries, or null for any other message. */
export function phoneReportView(message: Pick<CaseMessage, "content"> & { idempotencyKey?: string | null }): PhoneReportView | null {
  const key = message.idempotencyKey ?? ""
  if (!key.startsWith(PHONE_REPORT_KEY)) return null
  const [callId, ...sound] = key.slice(PHONE_REPORT_KEY.length).split(":")
  return { callId, text: message.content, recording: sound.includes("recorded"), retold: sound.includes("retold") }
}

const START = "(?:^|[^\\p{L}])"
const END = "(?![\\p{L}])"
const CALL_VERB = new RegExp(
  `${START}(?:${[
    "обади(?:те)? се", "да се обади(?:ш|те)?", "позвъни(?:те)?", "звънни(?:те)?", "да (?:звъннеш|позвъниш|звъни|звъниш)", "obadi se", "zvanni", "pozvani",
    "ruf(?:e|en)?", "anruf(?:en)?", "anzurufen", "telefonier(?:e|en)?",
    "позвони(?:те)?", "zadzwoń(?:cie)?", "zadzwon",
  ].join("|")})${END}`,
  "iu",
)
/** Words that are only a request at the start: "sună" also means "sounds", "phone" and "call" are nouns too. */
const CALL_FIRST = /^(?:(?:please|can you|could you|te rog|poți să|poti sa)[\s,]+)*(?:sun[ăai]|call|phone)(?![\p{L}])/iu
/** A question about calling, or a letter's own "rufen Sie uns an": explained, never phoned. */
const NOT_A_TASK = /(?:^|[^\p{L}])(?:как да|мога ли|трябва ли|wie kann|soll ich|muss ich|rufen sie|how (?:do|can) i)(?![\p{L}])/iu
const MAX_TASK = 600

export function detectPhoneTask(message: string): boolean {
  const text = message.trim()
  return text.length > 0 && text.length <= MAX_TASK && (CALL_VERB.test(text) || CALL_FIRST.test(text)) && !NOT_A_TASK.test(text)
}

/** Expensive and information numbers a call must never go to. */
const PAID = /^\+49(?:900|137|138|180|118|19)/

/** A German number as `+49…`, a short office number (115) as it is, anything else null. */
export function normalizePhoneNumber(input: string): string | null {
  const text = input.replace(/\(0\)/g, "").trim()
  if (!/^\+?[\d\s()/.–-]+$/.test(text)) return null
  const digits = text.replace(/\D/g, "")
  if (/^[1-9]\d{2,3}$/.test(digits) && !text.startsWith("+")) return digits.startsWith("118") ? null : digits
  const number = text.startsWith("+") ? `+${digits}` : digits.startsWith("00") ? `+${digits.slice(2)}` : digits.startsWith("0") ? `+49${digits.slice(1)}` : null
  if (!number || !/^\+49[1-9]\d{5,12}$/.test(number) || PAID.test(number)) return null
  return number
}

const NUMBER_IN_TEXT = /(?:^|[^\p{L}])(?:tel(?:efon)?(?:nummer)?|fon|rufnummer|hotline|servicenummer|телефон|тел)[.:\s]*(?:nr\.?)?[.:\s]*(\+?\(?\d[\d\s()/.–-]{4,22}\d)/giu

/** Numbers a letter names as its telephone (never its fax), in order, without repeats. */
export function findPhoneNumbers(text: string): string[] {
  const found = [...text.matchAll(NUMBER_IN_TEXT)].flatMap((match) => normalizePhoneNumber(match[1]) ?? [])
  return [...new Set(found)].slice(0, 5)
}

/** Bank data and secrets are taken out before anything leaves for a call. */
export function withoutBankData(text: string): string {
  return text
    .replace(/\b[A-Z]{2}\d{2}(?:[ ]?[A-Z0-9]{4}){2,7}(?:[ ]?[A-Z0-9]{1,4})?\b/g, "[IBAN]")
    .replace(/\b(?:\d{4}[ -]?){3}\d{4}\b/g, "[Kartennummer]")
    .replace(/(kontonummer|konto-nr\.?)\s*[:=]?\s*\d[\d ]{4,}/giu, "$1 […]")
    .replace(/(passwort|kennwort|zugangscode|парола|(?<![\p{L}])(?:pin|tan|puk))\s*[:=]\s*\S+/giu, "$1 […]")
}

const WORD = /[\p{L}\d]{4,}/gu
/** Words that stand in almost every task and say nothing about the case. */
const COMMON = new Set(["обади", "обадиш", "позвъни", "звънни", "моля", "попитай", "искам", "bitte", "anrufen", "telefon", "frage", "wegen", "писмо", "brief", "срок", "termin", "часа", "часът"])
const words = (text: string) => [...text.toLowerCase().matchAll(WORD)].map((match) => match[0]).filter((word) => !COMMON.has(word))

/**
 * The case a task speaks about, by shared words in its title and office. A word counts less the more
 * cases have it. Of several cases with one office the newest wins (`cases` is newest first).
 * Null when none fits, or two offices fit equally.
 */
export function matchCase(task: string, cases: readonly Pick<Case, "id" | "title" | "institution">[]): string | null {
  const wanted = new Set(words(task))
  const shared = cases.map((item) => ({ item, words: [...new Set(words(`${item.title} ${item.institution ?? ""}`))].filter((word) => wanted.has(word)) }))
  const seen = new Map<string, number>()
  for (const word of shared.flatMap((entry) => entry.words)) seen.set(word, (seen.get(word) ?? 0) + 1)
  const scored = shared.map((entry) => ({ item: entry.item, score: Math.round(entry.words.reduce((sum, word) => sum + 1 / seen.get(word)!, 0) * 1000) }))
  const best = Math.max(0, ...scored.map((entry) => entry.score))
  const [first, ...equal] = scored.filter((entry) => entry.score === best)
  if (!best || equal.some(({ item }) => !item.institution || item.institution !== first.item.institution)) return null
  return first.item.id
}

export type CaseMaterial = {
  case: Pick<Case, "title" | "institution" | "deadline">
  facts: readonly Pick<ExtractedFact, "key" | "value" | "confirmedAt">[]
  letters: readonly CaseLetterMaterial[]
  pages: readonly string[]
  messages: readonly Pick<CaseMessage, "role" | "content" | "idempotencyKey">[]
}

const UUID = /[0-9a-f]{8}-[0-9a-f]{4}-/i
const LETTER_MAX = 2500
export const CONTEXT_MAX = 12_000

/** Everything the case holds that helps on the phone, newest letters first. */
export function buildCallContext(material: CaseMaterial): string {
  const parts: string[] = [`Fall: ${material.case.title}`]
  if (material.case.institution) parts.push(`Stelle: ${material.case.institution}`)
  if (material.case.deadline) parts.push(`Frist: ${material.case.deadline}`)
  for (const fact of material.facts) {
    if (!UUID.test(fact.value)) parts.push(`${fact.key}: ${fact.value}${fact.confirmedAt ? "" : " (vom Kunden nicht bestätigt)"}`)
  }
  for (const { explanation, text } of [...material.letters].reverse()) {
    parts.push(
      [`Brief von ${explanation.senderName}: ${explanation.subject}`, explanation.deadline ? `Frist im Brief: ${explanation.deadline}` : "", text.slice(0, LETTER_MAX) || explanation.meaning].filter(Boolean).join("\n"),
    )
  }
  for (const page of material.pages) if (page.trim()) parts.push(`Dokument:\n${page.trim().slice(0, LETTER_MAX)}`)
  for (const report of material.messages.filter((m) => m.idempotencyKey?.startsWith(PHONE_REPORT_KEY)).slice(-2)) parts.push(`Früherer Anruf:\n${report.content.slice(0, 1200)}`)
  for (const message of material.messages.filter((m) => m.role === "user").slice(-3)) parts.push(`Vom Kunden geschrieben: ${message.content.slice(0, 800)}`)
  return withoutBankData(parts.join("\n\n")).slice(0, CONTEXT_MAX)
}

/** Who to ring: the case's office, else the sender of its newest letter. */
export function suggestCallee(material: CaseMaterial): string {
  return material.case.institution?.trim() || material.letters.at(-1)?.explanation.senderName.trim() || ""
}

export function suggestNumbers(material: CaseMaterial): string[] {
  return [...new Set([...material.letters.map((letter) => letter.text).reverse(), ...material.pages].flatMap(findPhoneNumbers))].slice(0, 5)
}

/** For the audit trail: enough to recognise the number, not to use it. */
export const redactNumber = (number: string) => (number.length > 6 ? `${number.slice(0, 4)}…${number.slice(-2)}` : number)
