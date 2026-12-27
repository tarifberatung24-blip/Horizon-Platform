/**
 * Pulls the answers of the Kindergeld and tax wizards out of the text of a
 * document (birth certificate, registration certificate, wage tax statement).
 * Plain patterns, no AI: the text never leaves our server. Anything not found
 * stays out of the result so the person fills it in; the wizard only fills
 * empty answers and shows every value for correction.
 */
export type FormKind = "kindergeld" | "steuer"
export type FormFields = Record<string, string>

const NAME = String.raw`[A-ZÄÖÜА-Я][a-zäöüßа-я'-]+`
const LABEL = String.raw`(?:Familienname|Nachname|Geburts|Фамилия)`
const STREET = String.raw`[A-ZÄÖÜ][\wäöüß.-]*(?:straße|strasse|str\.|weg|allee|platz|gasse|ring|damm|ufer|chaussee)\s*\d{1,4}\s?[a-z]?`

const flatten = (text: string) => text.replace(/\s+/g, " ")

/** dd.mm.yyyy (or dd/mm/yyyy) to yyyy-mm-dd, only for a real date. */
function toIsoDate(day: string, month: string, year: string): string | null {
  const d = Number(day)
  const m = Number(month)
  const y = Number(year)
  const date = new Date(Date.UTC(y, m - 1, d))
  if (date.getUTCFullYear() !== y || date.getUTCMonth() !== m - 1 || date.getUTCDate() !== d) return null
  return `${year}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`
}

function childBirthDate(flat: string, now: Date): string | undefined {
  const m = flat.match(/(?:Geburtsdatum|geboren am|Date of birth|Дата на раждане|роден[а]? на)[^\d]{0,40}(\d{1,2})[./](\d{1,2})[./](\d{4})/i)
  if (!m) return undefined
  const iso = toIsoDate(m[1], m[2], m[3])
  if (!iso) return undefined
  const year = Number(m[3])
  // A child for Kindergeld is under 25; a date outside that is a misread.
  return year >= now.getUTCFullYear() - 25 && iso <= now.toISOString().slice(0, 10) ? iso : undefined
}

function address(flat: string): string | undefined {
  const street = flat.match(new RegExp(STREET))
  if (!street) return undefined
  const after = flat.slice((street.index ?? 0) + street[0].length, (street.index ?? 0) + street[0].length + 40)
  const city = after.match(new RegExp(String.raw`^[\s,]*(\d{5})\s+(${NAME}(?:-${NAME})?)`))
  const base = street[0].replace(/\s+/g, " ").trim()
  return city ? `${base}, ${city[1]} ${city[2]}` : base
}

function kindergeld(flat: string, now: Date): FormFields {
  const out: FormFields = {}
  const isBirthCertificate = /Geburtsurkunde|Geburtenregister|Geburtenbuch|удостоверение за раждане|Birth certificate/i.test(flat)

  const birth = childBirthDate(flat, now)
  if (birth) out.childBirthDate = birth

  const given = flat.match(new RegExp(String.raw`(?:Vornamen?(?:\(n\))?|Име)\s*[:：]?\s*(${NAME}(?: (?!${LABEL})${NAME})?)`))
  const family = flat.match(new RegExp(String.raw`(?:Familienname|Nachname|Фамилия)\s*[:：]?\s*(${NAME}(?:-${NAME})?)`))
  const childNamed = flat.match(new RegExp(String.raw`(?:Name des Kindes|Име на детето|\bKind(?=\s*[:：])|Дете(?=\s*[:：]))\s*[:：]?\s*(${NAME} ${NAME})`))

  if (childNamed) out.childName = childNamed[1]
  else if (isBirthCertificate && given && family) out.childName = `${given[1]} ${family[1]}`
  else if (!isBirthCertificate) {
    if (given) out.firstName = given[1]
    if (family) out.lastName = family[1]
  }

  const addr = address(flat)
  if (addr && !isBirthCertificate) out.address = addr
  return out
}

/**
 * The first amount within a short distance after a label, as "31200.00". Reads the German way
 * (31.200,00 or 31 200,00), the English way (31,200.00) and whole euros with a currency sign
 * (31.200 EUR). Implausible values are dropped.
 */
function euroAfter(flat: string, label: RegExp): string | undefined {
  const at = flat.search(label)
  if (at < 0) return undefined
  const window = flat.slice(at, at + 260)
  const candidates: Array<{ index: number; value: number }> = []
  const add = (match: RegExpMatchArray | null, digits: (m: RegExpMatchArray) => string) => {
    if (match?.index !== undefined) candidates.push({ index: match.index, value: Number(digits(match)) })
  }
  add(window.match(/(\d{1,3}(?:[. ]\d{3})*|\d+),(\d{2})\b/), (m) => `${m[1].replace(/[. ]/g, "")}.${m[2]}`)
  // OCR sometimes reads the decimal comma as a dot: 27.650.00
  add(window.match(/(\d{1,3}(?:\.\d{3})+)\.(\d{2})\b/), (m) => `${m[1].replace(/\./g, "")}.${m[2]}`)
  add(window.match(/(\d{1,3}(?:,\d{3})+|\d+)\.(\d{2})\b/), (m) => `${m[1].replace(/,/g, "")}.${m[2]}`)
  add(window.match(/(\d{1,3}(?:[. ]\d{3})+|\d{3,7})\s*(?:€|EUR\b|Euro\b)/i), (m) => m[1].replace(/[. ]/g, ""))
  const first = candidates.filter((c) => c.value > 0 && c.value < 1_000_000).sort((x, y) => x.index - y.index)[0]
  return first ? first.value.toFixed(2) : undefined
}

function tax(flat: string, now: Date): FormFields {
  const out: FormFields = {}
  const maxYear = now.getUTCFullYear()
  const inRange = (y: number) => y >= 2015 && y <= maxYear

  const labelled = flat.match(/(?:Steuerjahr|Veranlagungszeitraum|Kalenderjahr|Bescheinigungszeitraum|Jahr)[^\d]{0,30}(20\d{2})/i)
  let year = labelled ? Number(labelled[1]) : undefined
  if (!year || !inRange(year)) {
    year = undefined
    // Without a label, trust the most frequent plausible year of a tax document.
    if (/Lohnsteuerbescheinigung|Steuerbescheid|Einkommensteuer|Jahresbescheinigung/i.test(flat)) {
      const counts = new Map<number, number>()
      for (const hit of flat.matchAll(/\b(20\d{2})\b/g)) {
        const y = Number(hit[1])
        if (inRange(y)) counts.set(y, (counts.get(y) ?? 0) + 1)
      }
      year = [...counts.entries()].sort((a, b) => b[1] - a[1] || b[0] - a[0])[0]?.[0]
    }
  }
  if (year) out.taxYear = String(year)

  const guessed: string[] = []
  let gross = euroAfter(flat, /Brutto[\s-]?arbeits[\s-]?lohn|Brutto[\s-]?lohn|Jahres[\s-]?brutto|Bruttojahres/i)
  let withheld = euroAfter(flat, /einbehaltene\s+Lohn\s?steuer|Lohnsteuer\s+(?:von|aus)\s+(?:Nr\.?\s*)?3/i)
  // A document that is clearly a wage tax statement but whose labels the scan garbled: the largest
  // amount is the gross wage, and the tax is the amount after a "Lohnsteuer" label (shown to the person to check).
  if ((!gross || !withheld) && /Lohnsteuer|Steuerbescheinigung|Arbeitslohn/i.test(flat)) {
    const amounts = [...flat.matchAll(/(\d{1,3}(?:\.\d{3})*),(\d{2})\b/g)]
      .map((m) => Number(`${m[1].replace(/\./g, "")}.${m[2]}`))
      .filter((value) => value >= 1000 && value < 1_000_000)
    if (!gross && amounts.length) { gross = Math.max(...amounts).toFixed(2); guessed.push("grossWage") }
    if (!withheld && gross) {
      const afterLabel = euroAfter(flat, /Lohn\s?steuer(?!\s?bescheinigung)/i)
      if (afterLabel && Number(afterLabel) < Number(gross) * 0.5 && Number(afterLabel) !== Number(gross)) { withheld = afterLabel; guessed.push("wageTax") }
    }
  }
  if (gross) out.grossWage = gross
  if (withheld) out.wageTax = withheld
  // Values guessed from a damaged scan are marked, so the screen tells the person to check them on the paper.
  if (guessed.length) out._uncertain = guessed.join(",")
  return out
}

export function parseFormText(kind: FormKind, text: string, now: Date = new Date()): FormFields {
  const flat = flatten(text)
  return kind === "kindergeld" ? kindergeld(flat, now) : tax(flat, now)
}

/**
 * Which wizard a document belongs to, from its text: a wage tax statement opens the
 * tax return, a birth certificate or registration certificate opens Kindergeld.
 * Official letters about these topics (an Familienkasse notice, a tax assessment)
 * are deliberately not matched: they stay letters with a deadline to explain.
 */
export function detectFormKind(text: string): FormKind | null {
  const flat = flatten(text)
  if (/Lohnsteuerbescheinigung/i.test(flat)) return "steuer"
  if (/Geburtsurkunde|Geburtenregister|Geburtenbuch|удостоверение за раждане|Birth certificate|Meldebescheinigung/i.test(flat)) return "kindergeld"
  return null
}

/** Short labels for the values a wizard can take from a document, per locale. */
export const FORM_FIELD_LABELS: Record<string, { bg: string; de: string }> = {
  firstName: { bg: "Име", de: "Vorname" },
  lastName: { bg: "Фамилия", de: "Nachname" },
  address: { bg: "Адрес", de: "Adresse" },
  childName: { bg: "Име на детето", de: "Name des Kindes" },
  childBirthDate: { bg: "Дата на раждане", de: "Geburtsdatum" },
  taxYear: { bg: "Данъчна година", de: "Steuerjahr" },
  grossWage: { bg: "Брутна заплата (EUR)", de: "Bruttoarbeitslohn (EUR)" },
  wageTax: { bg: "Удържан данък (EUR)", de: "Einbehaltene Lohnsteuer (EUR)" },
}
