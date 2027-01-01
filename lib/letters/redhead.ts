/**
 * RedHead on letters: every amount and every date the explanation names must be in the letter.
 * Pure and independent of the model that wrote the explanation.
 */

export type LetterCheck = { status: "passed" | "returned"; notes: { kind: "amount" | "date"; value: string }[] }

const MONTHS = ["januar", "februar", "märz", "april", "mai", "juni", "juli", "august", "september", "oktober", "november", "dezember"]

const iso = (day: number, month: number, year: number) => `${year < 100 ? 2000 + year : year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`

function dates(text: string): { iso: string; shown: string }[] {
  const numeric = [...text.matchAll(/(?<![\d.])(\d{1,2})\.\s?(\d{1,2})\.\s?(\d{4}|\d{2})(?![\d.]?\d)/g)].map((m) => ({ iso: iso(+m[1], +m[2], +m[3]), shown: m[0] }))
  const dashed = [...text.matchAll(/(?<!\d)(\d{4})-(\d{2})-(\d{2})(?!\d)/g)].map((m) => ({ iso: m[0], shown: m[0] }))
  const named = [...text.matchAll(new RegExp(`(?<!\\d)(\\d{1,2})\\.\\s*(${MONTHS.join("|")})\\s+(\\d{4})`, "giu"))].map((m) => ({ iso: iso(+m[1], MONTHS.indexOf(m[2].toLowerCase()) + 1, +m[3]), shown: m[0] }))
  return [...numeric, ...dashed, ...named]
}

/** `1.234,56`, `1 234,56`, `1234.56` and `1.234` as numbers. */
const toNumber = (raw: string) => Number(raw.replace(/\s/g, "").replace(/[.,](?=\d{3}(\D|$))/g, "").replace(",", "."))

const NUMBER = String.raw`\d+(?:[.,\s]\d{3})*(?:[.,]\d{1,2})?`
const MONEY = new RegExp(`(?:€|EUR)\\s?(${NUMBER})|(${NUMBER})\\s?(?:€|EUR|Euro|евро)`, "giu")

export function checkLetter(written: readonly string[], letterText: string, today: Date = new Date()): LetterCheck {
  const knownDates = new Set([...dates(letterText).map((date) => date.iso), today.toISOString().slice(0, 10)])
  const knownNumbers = new Set([...letterText.matchAll(new RegExp(NUMBER, "g"))].map((m) => toNumber(m[0])))
  const notes: LetterCheck["notes"] = []
  const add = (kind: "amount" | "date", value: string) => notes.some((note) => note.value === value) || notes.push({ kind, value })
  for (const text of written) {
    for (const date of dates(text)) if (!knownDates.has(date.iso)) add("date", date.shown)
    for (const m of text.matchAll(MONEY)) if (!knownNumbers.has(toNumber(m[1] ?? m[2]))) add("amount", m[0])
  }
  return { status: notes.length ? "returned" : "passed", notes }
}

const STAMP = {
  bg: { passed: "⛑️ Проверено: сумите и датите са от писмото.", returned: "⛑️ Върнато с бележки. Провери в писмото", amount: "сума", date: "дата" },
  de: { passed: "⛑️ Geprüft: Beträge und Daten stehen im Brief.", returned: "⛑️ Mit Anmerkungen zurück. Bitte im Brief prüfen", amount: "Betrag", date: "Datum" },
}

/** The stamp as the reader sees it; empty for an explanation that was not checked. */
export function letterStamp(check: LetterCheck | undefined, locale: "bg" | "de"): string {
  if (!check) return ""
  const copy = STAMP[locale]
  return check.status === "passed" ? copy.passed : `${copy.returned}: ${check.notes.map((note) => `${copy[note.kind]} ${note.value}`).join(", ")}.`
}

/**
 * Learning on the spot: a returned explanation is asked for once more, told what was not in the
 * letter. The better of the two is kept; a second call that fails changes nothing.
 */
export async function secondLook<T extends { check?: LetterCheck } | null>(first: T, again: (correction: string) => Promise<T>): Promise<T> {
  if (first?.check?.status !== "returned") return first
  const correction = `An earlier answer named these values, which are not in the letter: ${first.check.notes.map((note) => note.value).join(", ")}. Take every amount and date only from the letter, exactly as written there.`
  const second = await again(correction).catch(() => null)
  return second?.check && second.check.notes.length < first.check.notes.length ? (second as T) : first
}

/** The chat assistant's answer is passed through and gets a note when it names a value nobody gave. */
export function checkedStream(stream: ReadableStream<Uint8Array>, known: string, locale: "bg" | "de"): ReadableStream<Uint8Array> {
  const decoder = new TextDecoder()
  let answer = ""
  return stream.pipeThrough(new TransformStream<Uint8Array, Uint8Array>({
    transform(chunk, controller) {
      answer += decoder.decode(chunk, { stream: true })
      controller.enqueue(chunk)
    },
    flush(controller) {
      const check = checkLetter([answer + decoder.decode()], known)
      if (check.status === "returned") controller.enqueue(new TextEncoder().encode(`\n\n${chatStamp(check, locale)}`))
    },
  }))
}

const chatStamp = (check: LetterCheck, locale: "bg" | "de") =>
  `${locale === "bg" ? "⛑️ Провери, не е от твоите документи" : "⛑️ Bitte prüfen, steht nicht in deinen Unterlagen"}: ${check.notes.map((note) => note.value).join(", ")}.`
