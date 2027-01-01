/**
 * The phone consultant's side of a case: what the person asked for, which case it
 * belongs to, which number to ring and what the consultant may know. Pure: it calls
 * nothing and stores nothing.
 *
 * The consultant works for every case, so nothing here depends on the case's module.
 */
import { z } from "zod"
import type { Case, CaseAuditEvent, CaseMessage, ExtractedFact } from "@/lib/horizon/case/contract"
import type { CaseLetterMaterial } from "@/lib/horizon/case/repository/context"
import { MAIL_REPLY_KEY } from "@/lib/horizon/inbound/message"
import { berlinTime, offeredTimesSchema, type OfferedTime } from "./report"

export const CALL_LANGUAGES = ["de", "bg", "ru", "pl", "ro", "en"] as const
export type CallLanguage = (typeof CALL_LANGUAGES)[number]

export const PHONE_REQUESTED = "phone_call_requested"
export const PHONE_FINISHED = "phone_call_finished"
/** A call that stayed open past its cap: closed as failed, with the reason in the event. */
export const PHONE_GAVE_UP = "phone_call_gave_up"
/** Marks the case message that carries a call's report; followed by the call id. */
export const PHONE_REPORT_KEY = "phone-report:"

export type PendingCall = { callId: string; callee: string }
/** `retold`: the whole talk can also be heard in the person's own language. `offers`: times the person can still choose from. */
export type PhoneReportView = {
  callId: string
  text: string
  recording: boolean
  retold: boolean
  offers: OfferedTime[]
  /** The office needs a power of attorney (Vollmacht) before it will speak about the case. */
  vollmachtRequired: boolean
  /** The email the power of attorney goes to. */
  vollmachtEmail: string
  /** Why the office needs it. */
  vollmachtReason: string
}

export const isAhead = (offer: OfferedTime, now = new Date()) => berlinTime(offer.date, offer.time) > now.toISOString()
/** After these a second call has said nothing to the office, so the person may choose again. */
const NOT_TALKED = new Set<unknown>(["failed", "unknown", "not_reached", "cancelled", "number_not_allowed", "rejected"])

/** For each call the times the office offered, as long as they lie ahead and no second call took them up. */
export function openOffers(audit: readonly Pick<CaseAuditEvent, "action" | "metadata">[], now = new Date()): ReadonlyMap<string, OfferedTime[]> {
  const outcomes = new Map(audit.filter((event) => event.action === PHONE_FINISHED).map(({ metadata }) => [metadata.callId, metadata.outcome]))
  const takenUp = new Set(audit.filter((event) => event.action === PHONE_REQUESTED && event.metadata.follows && !NOT_TALKED.has(outcomes.get(event.metadata.callId))).map((event) => event.metadata.follows))
  return new Map(
    audit.flatMap(({ action, metadata }) => {
      if (action !== PHONE_FINISHED || takenUp.has(metadata.callId)) return []
      const offers = (offeredTimesSchema.safeParse(metadata.offers).data ?? []).filter((offer) => isAhead(offer, now))
      return offers.length ? [[String(metadata.callId), offers] as const] : []
    }),
  )
}

/** For each call the power of attorney (Vollmacht) the office asked for, as the finished call recorded it. */
export function openVollmacht(
  audit: readonly Pick<CaseAuditEvent, "action" | "metadata">[],
): ReadonlyMap<string, { required: boolean; email: string; reason: string }> {
  const schema = z.object({ required: z.boolean(), email: z.string(), reason: z.string() })
  return new Map(
    audit.flatMap(({ action, metadata }) => {
      if (action !== PHONE_FINISHED) return []
      const power = schema.safeParse(metadata.vollmacht).data
      return power?.required ? [[String(metadata.callId), power] as const] : []
    }),
  )
}

/** Words of a choice that say nothing about which time. Any other word, and the message is not a choice. */
const CHOICE_FILLER = new Set(
  "избирам искам взимам вземам вземи нека да е бъде часа час часът термин термина на в от за мен ми удобен удобно удобна става добре ок окей този моля обади се пак потвърди го и ich nehme nimm den der das am um uhr termin passt mir ja gut bitte ok okay bestätige ihn und ruf an noch mal einmal".split(" "),
)
const AGREES = /^(?:да|става|добре|ок|окей|удобен|удобно|ja|passt|gut|ok|okay|nehme)$/
const ORDINALS = [/^(?:първ|перв)\p{L}*$|^erste[rnm]?$/u, /^втор\p{L}*$|^zweite[rnm]?$/u, /^трет\p{L}*$|^dritte[rnm]?$/u, /^четвърти\p{L}*$|^vierte[rnm]?$/u, /^пет(?:и|ия|ият)$|^fünfte[rnm]?$/u]
const WEEKDAYS = [/^неделя$|^sonntag$/, /^понеделник$|^montag$/, /^вторник$|^dienstag$/, /^сряда$|^mittwoch$/, /^четвъртък$|^donnerstag$/, /^петък$|^freitag$/, /^събота$|^samstag$/]
const MONTHS = [/^(?:януари|januar)$/, /^(?:февруари|februar)$/, /^(?:март|märz)$/, /^(?:април|april)$/, /^(?:май|mai)$/, /^(?:юни|juni)$/, /^(?:юли|juli)$/, /^(?:август|august)$/, /^(?:септември|september)$/, /^(?:октомври|oktober)$/, /^(?:ноември|november)$/, /^(?:декември|dezember)$/]

/**
 * The offered time a message chooses: "вторият", "четвъртък", "14-ти", "в 10:30", "den ersten".
 * A choice makes the phone ring, so every word must belong to one and exactly one time must fit; else null.
 */
export function matchOffer(message: string, offers: readonly OfferedTime[]): OfferedTime | null {
  const text = message.toLowerCase().replace(/(\d)\s*-\s*(?:ти|ви|ри|ми)(?!\p{L})/gu, "$1.").replace(/[!,;„“"]|\.(?=\s*$)|(?<=\p{L})\./gu, " ").trim()
  if (!text || text.length > 100) return null
  let left = offers.map((offer, index) => ({ offer, index }))
  let named = false
  const keep = (fits: (offer: OfferedTime, index: number) => boolean) => {
    named = true
    left = left.filter(({ offer, index }) => fits(offer, index))
  }
  const parts = text.split(/\s+/)
  let agrees = false
  for (const [i, part] of parts.entries()) {
    const pair = /^(\d{1,2})[.:](\d{2})(?:\.(?:\d{4})?)?$/.exec(part)
    const day = /^(\d{1,2})\.$/.exec(part)
    const bare = /^\d{1,2}$/.exec(part)
    const ordinal = ORDINALS.findIndex((pattern) => pattern.test(part))
    const weekday = WEEKDAYS.findIndex((pattern) => pattern.test(part))
    const month = MONTHS.findIndex((pattern) => pattern.test(part))
    if (pair) keep(({ date, time }) => time === `${pair[1].padStart(2, "0")}:${pair[2]}` || (!part.includes(":") && date.slice(5) === `${pair[2]}-${pair[1].padStart(2, "0")}`))
    else if (day) keep(({ date }) => Number(date.slice(8)) === Number(day[1]))
    else if (bare) {
      const isDay = MONTHS.some((pattern) => pattern.test(parts[i + 1] ?? ""))
      const isHour = /^(?:часа|uhr)$/.test(parts[i + 1] ?? "") || /^(?:в|um)$/.test(parts[i - 1] ?? "")
      keep(({ date, time }) => (!isHour && Number(date.slice(8)) === Number(part)) || (!isDay && time === `${part.padStart(2, "0")}:00`))
    } else if (ordinal >= 0) keep((_, index) => index === ordinal)
    else if (/^(?:последн\p{L}*|letzte[rnm]?)$/u.test(part)) keep((_, index) => index === offers.length - 1)
    else if (weekday >= 0) keep(({ date }) => new Date(`${date}T00:00:00Z`).getUTCDay() === weekday)
    else if (month >= 0) keep(({ date }) => Number(date.slice(5, 7)) === month + 1)
    else if (!CHOICE_FILLER.has(part)) return null
    agrees ||= AGREES.test(part)
  }
  return left.length === 1 && (named || agrees) ? left[0].offer : null
}

/** Calls the person said yes to that have no result yet. */
export function openPhoneCalls(audit: readonly Pick<CaseAuditEvent, "action" | "metadata">[]): (PendingCall & { locale: "bg" | "de" })[] {
  const finished = new Set(audit.filter((event) => event.action === PHONE_FINISHED || event.action === PHONE_GAVE_UP).map((event) => event.metadata.callId))
  return audit
    .filter((event) => event.action === PHONE_REQUESTED && typeof event.metadata.callId === "string" && !finished.has(event.metadata.callId))
    .map(({ metadata }) => ({ callId: String(metadata.callId), callee: String(metadata.callee ?? ""), locale: metadata.locale === "de" ? "de" : "bg" }))
}

/**
 * When a call was created, from the audit trail alone — nothing lives in memory.
 * A call with no result after this long is closed as failed, with the reason in the event. The
 * consultant itself hangs up after 15 minutes; this is only for a result that never comes, so it
 * leaves time for a queue and for a consultant that is away for a while.
 */
export const CALL_CAP_MS = 24 * 60 * 60_000

export function callStartedAt(audit: readonly Pick<CaseAuditEvent, "action" | "metadata" | "createdAt">[], callId: string): string | null {
  const started = audit.find((event) => event.action === PHONE_REQUESTED && event.metadata.callId === callId)
  return started?.createdAt ?? null
}

export const callCapExceeded = (startedAt: string, now = new Date()): boolean => now.getTime() - new Date(startedAt).getTime() > CALL_CAP_MS

export const phoneReportKey = (callId: string, sound: { recording: boolean; retold: boolean }) =>
  `${PHONE_REPORT_KEY}${callId}${sound.recording ? ":recorded" : ""}${sound.retold ? ":retold" : ""}`

/** The report a case message carries, or null for any other message. The Vollmacht words come from the finished call's event. */
export function phoneReportView(
  message: Pick<CaseMessage, "content"> & { idempotencyKey?: string | null },
  open?: ReadonlyMap<string, OfferedTime[]>,
  vollmacht?: ReadonlyMap<string, { required: boolean; email: string; reason: string }>,
): PhoneReportView | null {
  const key = message.idempotencyKey ?? ""
  if (!key.startsWith(PHONE_REPORT_KEY)) return null
  const [callId, ...sound] = key.slice(PHONE_REPORT_KEY.length).split(":")
  const power = vollmacht?.get(callId)
  return {
    callId,
    text: message.content,
    recording: sound.includes("recorded"),
    retold: sound.includes("retold"),
    offers: open?.get(callId) ?? [],
    vollmachtRequired: power?.required ?? false,
    vollmachtEmail: power?.email ?? "",
    vollmachtReason: power?.reason ?? "",
  }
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
  for (const answer of material.messages.filter((m) => m.idempotencyKey?.startsWith(MAIL_REPLY_KEY)).slice(-2)) parts.push(`E-Mail-Antwort:\n${answer.content.slice(0, 1200)}`)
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
