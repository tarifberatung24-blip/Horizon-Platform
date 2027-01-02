/**
 * RedHead on letters: every amount, date, IBAN and reference number the explanation names must be
 * in the letter, the sender it names too, and its deadline must be the letter's deadline.
 * Pure and independent of the model that wrote the explanation. It lowers mistakes, it cannot rule them out.
 */

export type NoteKind = "amount" | "date" | "iban" | "reference" | "sender" | "deadline"
export type LetterCheck = {
  status: "passed" | "returned"
  notes: { kind: NoteKind; value: string }[]
  /** Where the letter says what was confirmed. Older stored checks have none. */
  found?: { value: string; quote: string }[]
}

/** What the explanation claims as a whole, checked besides the values inside its text. */
export type LetterClaims = { sender?: string; deadline?: string | null }

const MONTHS = ["januar", "februar", "märz", "april", "mai", "juni", "juli", "august", "september", "oktober", "november", "dezember"]

const BG_MONTHS = ["януари", "февруари", "март", "април", "май", "юни", "юли", "август", "септември", "октомври", "ноември", "декември"]
const NAMED_MONTH = [...MONTHS, ...BG_MONTHS].join("|")
const monthNumber = (name: string) => ((MONTHS.indexOf(name.toLowerCase()) + 1) || (BG_MONTHS.indexOf(name.toLowerCase()) + 1))

const iso = (day: number, month: number, year: number) => `${year < 100 ? 2000 + year : year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`

function dates(text: string): { iso: string; shown: string }[] {
  const numeric = [...text.matchAll(/(?<![\d.])(\d{1,2})\.\s?(\d{1,2})\.\s?(\d{4}|\d{2})(?![\d.]?\d)/g)].map((m) => ({ iso: iso(+m[1], +m[2], +m[3]), shown: m[0] }))
  const dashed = [...text.matchAll(/(?<!\d)(\d{4})-(\d{2})-(\d{2})(?!\d)/g)].map((m) => ({ iso: m[0], shown: m[0] }))
  const named = [...text.matchAll(new RegExp(`(?<!\\d)(\\d{1,2})(?:\\.|-?(?:ви|ри|ти|ми))?\\s*(${NAMED_MONTH})\\s+(\\d{4})`, "giu"))].map((m) => ({ iso: iso(+m[1], monthNumber(m[2]), +m[3]), shown: m[0] }))
  return [...numeric, ...dashed, ...named]
}

/** "bis 15.01." or "до 15 януари": a day and month without a year, as `MM-DD`. */
function daysWithoutYear(text: string): string[] {
  const numeric = [...text.matchAll(/(?<![\d.])(\d{1,2})\.\s?(\d{1,2})\.(?!\s?\d)/g)].map((m) => iso(+m[1], +m[2], 2000).slice(5))
  const named = [...text.matchAll(new RegExp(`(?<!\\d)(\\d{1,2})(?:\\.|-?(?:ви|ри|ти|ми))?\\s*(${NAMED_MONTH})(?!\\p{L})(?!\\s+\\d{4})`, "giu"))].map((m) => iso(+m[1], monthNumber(m[2]), 2000).slice(5))
  return [...numeric, ...named]
}

/** `1.234,56`, `1 234,56`, `1234.56` and `1.234` as numbers. */
const toNumber = (raw: string) => Number(raw.replace(/\s/g, "").replace(/[.,](?=\d{3}(\D|$))/g, "").replace(",", "."))

const NUMBER = String.raw`\d+(?:[.,\s]\d{3})*(?:[.,]\d{1,2})?`
const MONEY = new RegExp(`(?:€|EUR)\\s?(${NUMBER})|(${NUMBER})\\s?(?:€|EUR|Euro|евро)`, "giu")

const IBAN = /(?<![A-Z0-9])[A-Z]{2}\d{2}(?:[ \u00a0]?[A-Z0-9]{4}){2,7}(?:[ \u00a0]?\d{1,3})?(?![A-Z0-9])/g
const compact = (text: string) => text.replace(/[\s\u00a0]/g, "").toUpperCase()

/** Case, invoice and customer numbers: a token with four or more digits that is no date and no amount. */
function references(text: string): string[] {
  const rest = text
    .replace(IBAN, " ")
    .replace(MONEY, " ")
    .replace(/(?<!\d)\d{1,2}\.\s?\d{1,2}\.\s?(?:\d{4}|\d{2})?(?!\d)|(?<!\d)\d{4}-\d{2}-\d{2}(?!\d)/g, " ")
  return [...rest.matchAll(/(?<![\p{L}\d])[\p{L}\d]*\d[\p{L}\d]*(?:[-/.][\p{L}\d]+)*/gu)]
    .map((m) => m[0])
    .filter((token) => {
      const digits = token.replace(/\D/g, "").length
      if (digits < 4 || /^\d{1,3}(?:\.\d{3})+$/.test(token) || /^(?:\d{1,2}[./])?20\d\d(?:[-/]20\d\d)?$/.test(token)) return false
      return digits >= 6 || /[\p{L}\-/]/u.test(token)
    })
}

const COMPANY_WORDS = new Set(["gmbh", "kg", "ag", "ohg", "mbh", "co", "der", "die", "das", "für", "und", "von", "des", "eg"])
const senderWords = (name: string) => (name.toLowerCase().match(/[\p{L}\d]{3,}/gu) ?? []).filter((word) => !COMPANY_WORDS.has(word))

/** The words that make a date a deadline, looked for just before or after it. */
const CUE_BEFORE = /(?<!\p{L})(?:bis(?:\s+(?:zum|spätestens))?|spätestens(?:\s+(?:am|bis))?|frist\p{L}*|\p{L}*frist|fällig\p{L}*(?:\s+am)?|zahlbar|zahlungsziel|do|до|срок\p{L}*)[^\p{L}\d]{0,6}(?:(?:zum|den|am)\s+)?$/iu
const CUE_AFTER = /^[^\p{L}\d]{0,3}(?:fällig|zu\s+(?:zahlen|überweisen))/iu

const places = (letterText: string) => dates(letterText).map((date) => {
  const at = letterText.indexOf(date.shown)
  const cue = CUE_BEFORE.test(letterText.slice(Math.max(0, at - 40), at)) || CUE_AFTER.test(letterText.slice(at + date.shown.length, at + date.shown.length + 30))
  return { ...date, cue }
})

/** A short piece of the letter around the value, so the reader sees it in its place. */
function excerpt(letterText: string, at: number, length: number): string {
  const from = Math.max(0, at - 45)
  const to = Math.min(letterText.length, at + length + 45)
  return `${from > 0 ? "…" : ""}${letterText.slice(from, to).replace(/\s+/g, " ").trim()}${to < letterText.length ? "…" : ""}`
}

export function checkLetter(written: readonly string[], letterText: string, today: Date = new Date(), claims: LetterClaims = {}): LetterCheck {
  const inLetter = places(letterText)
  const knownDates = new Set([...inLetter.map((date) => date.iso), today.toISOString().slice(0, 10)])
  const knownDays = new Set(daysWithoutYear(letterText))
  const numbersInLetter = [...letterText.matchAll(new RegExp(NUMBER, "g"))]
  const knownNumbers = new Set(numbersInLetter.map((m) => toNumber(m[0])))
  const letterCompact = compact(letterText)
  const notes: LetterCheck["notes"] = []
  const found: NonNullable<LetterCheck["found"]> = []
  const add = (kind: NoteKind, value: string) => notes.some((note) => note.value === value) || notes.push({ kind, value })
  const seen = (value: string, at: number, length: number) => {
    if (at < 0 || found.length >= 8 || found.some((item) => item.value === value)) return
    found.push({ value, quote: excerpt(letterText, at, length) })
  }

  // The deadline first: its note wins over a plain "date" note for the same day.
  const deadline = claims.deadline ?? null
  if (deadline) {
    const shown = deadline.split("-").reverse().join(".")
    const here = inLetter.filter((date) => date.iso === deadline)
    const best = here.find((date) => date.cue) ?? here[0]
    if (best && !best.cue && inLetter.some((date) => date.cue && date.iso !== deadline)) add("deadline", shown)
    else if (best) seen(shown, letterText.indexOf(best.shown), best.shown.length)
  }

  for (const text of written) {
    for (const date of dates(text)) {
      const match = inLetter.find((item) => item.iso === date.iso)
      if (match) seen(date.iso.split("-").reverse().join("."), letterText.indexOf(match.shown), match.shown.length)
      else if (!knownDates.has(date.iso) && !knownDays.has(date.iso.slice(5)) && !(date.iso === deadline && notes.length && notes[0].kind === "deadline")) add("date", date.shown)
    }
    for (const m of text.matchAll(MONEY)) {
      const value = toNumber(m[1] ?? m[2])
      if (!knownNumbers.has(value)) add("amount", m[0])
      else {
        const match = numbersInLetter.find((item) => toNumber(item[0]) === value)
        if (match) seen(m[0], match.index, match[0].length)
      }
    }
    for (const m of text.matchAll(IBAN)) {
      if (!letterCompact.includes(compact(m[0]))) add("iban", m[0])
      else seen(m[0], letterText.search(new RegExp(compact(m[0]).split("").join("\\s?"), "i")), m[0].length)
    }
    for (const token of references(text)) {
      if (!letterCompact.includes(compact(token))) add("reference", token)
      else seen(token, letterText.toUpperCase().indexOf(token.toUpperCase()), token.length)
    }
  }

  const words = senderWords(claims.sender ?? "")
  if (words.length) {
    const lower = letterText.toLowerCase()
    const word = words.find((item) => lower.includes(item))
    if (word) seen(claims.sender!, lower.indexOf(word), word.length)
    else add("sender", claims.sender!)
  }
  return { status: notes.length ? "returned" : "passed", notes, ...(found.length ? { found } : {}) }
}

const STAMP = {
  bg: { passed: "⛑️ Проверено: сумите, датите и номерата са от писмото.", returned: "⛑️ Върнато с бележки. Провери в писмото", amount: "сума", date: "дата", iban: "IBAN", reference: "номер", sender: "подател", deadline: "срок" },
  de: { passed: "⛑️ Geprüft: Beträge, Daten und Nummern stehen im Brief.", returned: "⛑️ Mit Anmerkungen zurück. Bitte im Brief prüfen", amount: "Betrag", date: "Datum", iban: "IBAN", reference: "Nummer", sender: "Absender", deadline: "Frist" },
}

/** "дата 25.01.2027, IBAN DE…": what RedHead doubts, for the question before sending. */
export function doubtList(notes: LetterCheck["notes"], locale: "bg" | "de"): string {
  return notes.map((note) => `${STAMP[locale][note.kind]} ${note.value}`).join(", ")
}

/** The notes whose value still stands in the text about to leave; a corrected value asks nothing. */
export function openDoubts(check: LetterCheck | undefined, text: string): LetterCheck["notes"] {
  const plain = compact(text)
  return (check?.notes ?? []).filter((note) => plain.includes(compact(note.value)))
}

/** The stamp as the reader sees it; empty for an explanation that was not checked. */
export function letterStamp(check: LetterCheck | undefined, locale: "bg" | "de"): string {
  if (!check) return ""
  const copy = STAMP[locale]
  return check.status === "passed" ? copy.passed : `${copy.returned}: ${doubtList(check.notes, locale)}.`
}

/**
 * Learning on the spot: a returned explanation is asked for once more, told what was not in the
 * letter. The better of the two is kept; a second call that fails changes nothing.
 */
export async function secondLook<T extends { check?: LetterCheck } | null>(first: T, again: (correction: string) => Promise<T>): Promise<T> {
  // A sender alone is not asked again: it is usually a logo the reading missed, and asking cannot bring it back.
  if (first?.check?.status !== "returned" || first.check.notes.every((note) => note.kind === "sender")) return first
  const correction = `An earlier answer named these values, which are not in the letter: ${first.check.notes.map((note) => note.value).join(", ")}. Take every amount and date only from the letter, exactly as written there.`
  const second = await again(correction).catch(() => null)
  return second?.check && second.check.notes.length < first.check.notes.length ? (second as T) : first
}

const MAIL_STAMP = {
  bg: { passed: "⛑️ Проверено: в имейла няма суми, дати и номера, които не си дал.", returned: "⛑️ Върнато с бележки. Провери преди да изпратиш" },
  de: { passed: "⛑️ Geprüft: keine Beträge, Daten oder Nummern, die du nicht genannt hast.", returned: "⛑️ Mit Anmerkungen zurück. Vor dem Senden prüfen" },
}

/** The stamp under an e-mail HORIZON wrote: what it names must come from the person or their papers. */
export function mailStamp(check: LetterCheck | undefined, locale: "bg" | "de"): string {
  if (!check) return ""
  const copy = MAIL_STAMP[locale]
  return check.status === "passed" ? copy.passed : `${copy.returned}: ${doubtList(check.notes, locale)}.`
}

/** The chat assistant's answer is passed through and gets a note when it names a value nobody gave. */
export function checkedStream(stream: ReadableStream<Uint8Array>, known: string, locale: "bg" | "de", onReturned?: (check: LetterCheck) => Promise<unknown>): ReadableStream<Uint8Array> {
  const decoder = new TextDecoder()
  let answer = ""
  return stream.pipeThrough(new TransformStream<Uint8Array, Uint8Array>({
    transform(chunk, controller) {
      answer += decoder.decode(chunk, { stream: true })
      controller.enqueue(chunk)
    },
    async flush(controller) {
      const check = checkLetter([answer + decoder.decode()], known)
      if (check.status !== "returned") return
      controller.enqueue(new TextEncoder().encode(`\n\n${chatStamp(check, locale)}`))
      await onReturned?.(check)?.catch(() => null)
    },
  }))
}

const chatStamp = (check: LetterCheck, locale: "bg" | "de") =>
  `${locale === "bg" ? "⛑️ Провери, не е от твоите документи" : "⛑️ Bitte prüfen, steht nicht in deinen Unterlagen"}: ${check.notes.map((note) => note.value).join(", ")}.`
