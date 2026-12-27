/**
 * Turns the model's raw letter into one that can be sent as an e-mail.
 *
 * The model never sees the sender's name or address; it writes `[Name]` instead and
 * sometimes adds a paper-letter header (`[Your Address]`, `[Date]`, `[Customer Number]`).
 * An e-mail needs no such header, so it is removed here, and the signature is filled in
 * code. A gap inside a sentence is a fact only the user knows and stays open: the form
 * shows a field for it. Client-safe and deterministic.
 */

const PLACEHOLDER = /\[([^\][\n]{1,60})\]/g
const SALUTATION =
  /^\s*(?:sehr geehrte|guten (?:tag|morgen|abend)|hallo|hi\b|hey\b|liebe|moin|servus|уважаем|здравей|здрасти|добър ден|скъп|мил[иа]?\s)/i
const CLOSING = /(?:grüße?n?|grüsse?n?|gruß|gruss|hochachtungsvoll|поздрав\S*|уважение)\s*[,.!]?\s*$/i
const SENDER_NAME =
  /^(?:(?:your|full|sender|ihr|dein|mein|vollständiger|voller|вашето|твоето|моето|пълно)\s+)?(?:name|име)$|^(?:vorname,? nachname|vor- und nachname|vor- und zuname|name des absenders|absender|unterschrift|signature|your signature|ihre unterschrift|име и фамилия|вашите имена|подпис)$/i
const HEADER =
  /address|adresse|anschrift|адрес|\bdate\b|datum|дата|customer number|kundennummer|клиентски номер|street|straße|strasse|улица|\bplz\b|\bcity\b|\bstadt\b|\bort\b|град|място|phone|telefon|телефон|e-?mail|имейл/i
const LABEL =
  /(?:absender|name|adresse|anschrift|datum|ort|kundennummer|kunden-nr|telefon|e-?mail|подател|име|адрес|дата|град|клиентски номер|телефон|имейл)\s*\.?\s*:/gi

/** A signature the model wrote as a word instead of a [placeholder]: "Ihr Name" on its own line or right after the closing. */
const BARE_NAME =
  /^[\s*_(<]*(?:(?:ihr|dein|mein|your|вашето|твоето)\s+(?:vollständiger\s+|voller\s+|full\s+)?(?:name|име)|vor-? und (?:nachname|zuname)|vorname,? nachname|name des absenders|ihre unterschrift|име и фамилия|вашите имена)[\s*_)>.]*$/i
const CLOSING_WITH_BARE_NAME = /^(.*(?:grüßen?|grüssen?|gruß|gruss|hochachtungsvoll|поздрави?|уважение)\s*[,.!]?)\s+(?:ihr|dein|вашето|твоето)\s+(?:name|име)\s*$/i

type Kind = "name" | "header" | "gap"

function kindOf(label: string): Kind {
  const text = label.trim()
  if (SENDER_NAME.test(text)) return "name"
  return HEADER.test(text) ? "header" : "gap"
}

function kindsIn(line: string): Kind[] {
  return [...line.matchAll(PLACEHOLDER)].map((match) => kindOf(match[1]))
}

/** Only placeholders of the header or the signature, with at most their labels and punctuation around them. */
function isDetailsLine(line: string, kinds: Kind[]): boolean {
  if (kinds.length === 0 || kinds.includes("gap")) return false
  return !/[\p{L}\p{N}]/u.test(line.replace(PLACEHOLDER, "").replace(LABEL, ""))
}

/** "Hallo [Name]," greets the recipient, never the sender: use a greeting without a name. */
function neutralGreeting(line: string): string {
  if (/^\s*sehr geehrte/i.test(line)) return "Sehr geehrte Damen und Herren,"
  if (/^\s*уважаем/i.test(line)) return "Уважаеми госпожи и господа,"
  return /\p{Script=Cyrillic}/u.test(line.replace(PLACEHOLDER, "")) ? "Здравейте," : "Hallo,"
}

/** One line, no brackets or control characters, bounded length; empty when there is no usable name. */
export function cleanSenderName(value: unknown): string {
  if (typeof value !== "string") return ""
  return value.replace(/[\u0000-\u001f[\]<>]+/g, " ").replace(/\s{2,}/g, " ").trim().slice(0, 100)
}

export function finishLetter(text: string, senderName: string | null): string {
  const signature = cleanSenderName(senderName) || "[Name]"
  const lines = text
    .replace(/\r\n/g, "\n")
    .split("\n")
    .flatMap((line) => {
      const inline = CLOSING_WITH_BARE_NAME.exec(line)
      return inline ? [inline[1], "[Name]"] : [BARE_NAME.test(line) ? "[Name]" : line]
    })
  const greetingAt = lines.findIndex((line) => SALUTATION.test(line))
  const out: string[] = []

  lines.forEach((line, index) => {
    const kinds = kindsIn(line)
    if (kinds.length === 0) return void out.push(line)
    if (index === greetingAt) return void out.push(neutralGreeting(line))
    const beforeGreeting = index < greetingAt
    if (beforeGreeting && !kinds.includes("gap") && !/^\s*(?:betreff|относно)/i.test(line)) return
    if (isDetailsLine(line, kinds)) {
      if (kinds.includes("name")) out.push(signature)
      return
    }
    out.push(line.replace(PLACEHOLDER, (match, label: string) => (kindOf(label) === "name" ? signature : match)))
  })

  const letter = out.join("\n").replace(/[ \t]+$/gm, "").replace(/\n{3,}/g, "\n\n").trim()
  return CLOSING.test(letter) ? `${letter}\n${signature}` : letter
}

/**
 * Users often type the missing value inside the brackets ("[Berlin]"). Only the gaps the
 * letter came with count as open; brackets around anything else are dropped.
 */
export function unwrapFilledGaps(text: string, openGaps: readonly string[]): string {
  return text.replace(PLACEHOLDER, (match, inner: string) => (openGaps.includes(match) ? match : inner.trim()))
}
