/**
 * Deterministic field extraction from OCR text. Pure and dependency-free so it
 * can be tested directly and reused by the authenticated scan endpoint.
 *
 * Contract: a field is only reported when the document actually contains it. An
 * absent value is `value: null` with confidence 0 — never an invented string.
 * Every value carries the supporting line and its page so the customer can see
 * where it came from and correct it.
 */

export type ExtractedFieldKey =
  | "firstName"
  | "lastName"
  | "address"
  | "providerName"
  | "customerNumber"
  | "contractNumber"
  | "meterNumber"
  | "maloId"
  // Kfz (Zulassungsbescheinigung / Versicherungsschein)
  | "hsn"
  | "tsn"
  | "firstRegistration"
  | "licensePlate"
  | "holderName"
  | "sfClass"
  | "coverageType"
  // Strom / Gas (Jahresabrechnung)
  | "postcode"
  | "annualConsumptionKwh"
  | "workingPriceCtKwh"
  | "basePriceEurYear"
  | "contractEnd"

export type ExtractedField = {
  key: ExtractedFieldKey
  value: string | null
  confidence: number
  page: number | null
  /** The OCR line the value was read from, shown as evidence. */
  evidence: string | null
}

export type OcrPage = { pageNo: number; text: string; confidence: number }

export const EXTRACTED_FIELD_KEYS: readonly ExtractedFieldKey[] = [
  "firstName",
  "lastName",
  "address",
  "providerName",
  "customerNumber",
  "contractNumber",
  "meterNumber",
  "maloId",
  "hsn",
  "tsn",
  "firstRegistration",
  "licensePlate",
  "holderName",
  "sfClass",
  "coverageType",
  "postcode",
  "annualConsumptionKwh",
  "workingPriceCtKwh",
  "basePriceEurYear",
  "contractEnd",
]

type Matcher = {
  key: ExtractedFieldKey
  patterns: RegExp[]
  confidence: number
  /** Optional clean-up of the captured text (never adds information). */
  normalize?: (value: string) => string
}

const LINE_SPLIT = /\r?\n+/
const WHITESPACE = /\s+/g

function cleanLine(line: string): string {
  return line.replace(WHITESPACE, " ").trim()
}

/**
 * Label-driven matchers. Each pattern captures the value after its label; the
 * patterns accept German, Bulgarian and common English label spellings because
 * the source documents come from German and Bulgarian providers.
 */
const MATCHERS: Matcher[] = [
  {
    key: "customerNumber",
    confidence: 0.8,
    patterns: [
      /(?:Kundennummer|Kunden-Nr\.?|Kd\.?-?Nr\.?|Kundenkonto|клиентски номер|номер на клиент)\s*[:\-]?\s*([A-Z0-9][\w\-/.]{2,39})/i,
    ],
  },
  {
    key: "contractNumber",
    confidence: 0.8,
    patterns: [
      /(?:Vertragsnummer|Vertrags-Nr\.?|Vertragskonto|Vertrag\s*Nr\.?|договор\s*(?:№|номер)|номер на договор)\s*[:\-]?\s*([A-Z0-9][\w\-/.]{2,39})/i,
    ],
  },
  {
    key: "meterNumber",
    confidence: 0.75,
    patterns: [
      /(?:Zählernummer|Zähler\s*Nr\.?|Zählpunktbezeichnung|електромер|номер на електромер)\s*[:\-]?\s*([A-Z0-9][\w\-/.]{3,39})/i,
    ],
  },
  {
    key: "maloId",
    confidence: 0.85,
    patterns: [/(?:MaLo(?:\s*-?\s*ID)?|Marktlokation|MaLo-ID|мало\s*ид)\s*[:\-]?\s*([A-Z0-9]{6,40})/i],
  },
  {
    key: "providerName",
    confidence: 0.6,
    patterns: [
      /(?:Energieversorger|Versorger|Lieferant|Anbieter|Grundversorger|доставчик)\s*[:\-]?\s*([A-ZÄÖÜ][\wÄÖÜäöüß&.\- ]{2,59})/,
    ],
  },
  {
    key: "hsn",
    confidence: 0.85,
    patterns: [
      /HSN\s*[\/&]\s*TSN\s*[:\-]?\s*(\d{4})\s*[\/ ]\s*[A-Z0-9]{3}\b/i,
      /(?:HSN|Herstellerschl[üu]ssel(?:nummer)?|ключ на производителя)\s*[:\-]?\s*(\d{4})\b/i,
    ],
  },
  {
    key: "tsn",
    confidence: 0.85,
    patterns: [
      /HSN\s*[\/&]\s*TSN\s*[:\-]?\s*\d{4}\s*[\/ ]\s*([A-Z0-9]{3})\b/i,
      /(?:TSN|Typschl[üu]ssel(?:nummer)?|ключ на типа)\s*[:\-]?\s*([A-Z0-9]{3})\b/i,
    ],
    normalize: (value) => value.toUpperCase(),
  },
  {
    key: "firstRegistration",
    confidence: 0.8,
    patterns: [
      /(?:Datum der Erstzulassung|Erstzulassung(?:sdatum)?|Tag der ersten Zulassung|дата на първа регистрация|първа регистрация)\s*[:\-]?\s*(\d{1,2}\.\d{1,2}\.(?:\d{4}|\d{2}))\b/i,
    ],
  },
  {
    key: "licensePlate",
    confidence: 0.75,
    patterns: [
      /(?:Amtliches Kennzeichen|Amtl\.?\s*Kennzeichen|Kennzeichen|регистрационен номер|рег\.?\s*номер)\s*[:\-]?\s*([A-ZÄÖÜ]{1,3}[ \-]{1,2}[A-Z]{1,2}[ \-]{0,2}\d{1,4}[EH]?)\b/,
    ],
    normalize: (value) => value.replace(/\s+/g, " ").trim(),
  },
  {
    key: "holderName",
    confidence: 0.6,
    patterns: [
      /(?:Fahrzeughalter(?:in)?|Versicherungsnehmer(?:in)?|Halter(?:in)?|Притежател|Собственик)\s*[:\-]?\s*([A-ZÄÖÜА-Я][\wÄÖÜäöüßа-яА-Я.\-]+(?:\s+[A-ZÄÖÜА-Я][\wÄÖÜäöüßа-яА-Я.\-]+){1,3})/,
    ],
  },
  {
    key: "sfClass",
    confidence: 0.8,
    patterns: [
      /(?:Schadenfreiheitsklasse|Schadenfreiheits-Klasse|SF-?\s?Klasse|SF-Rabatt|SFR|клас SF|SF клас)(?:\s*(?:Kasko|KH|VK|TK|Haftpflicht))?\s*[:\-]?\s*(SF\s?(?:\d{1,2}(?:\/2)?|[0½])|\d{1,2}(?:\/2)?|S|M)(?![\wÄÖÜäöüß])/i,
    ],
  },
  {
    key: "coverageType",
    confidence: 0.7,
    patterns: [
      /(?:Versicherungsumfang|Deckungsumfang|Kaskoart|Kasko-Art|Versicherungsart|вид покритие|покритие)\s*[:\-]?\s*((?:Vollkasko|Teilkasko|Kfz-Haftpflicht|Haftpflicht)[\wÄÖÜäöüß+,&/ \-]{0,40})/i,
      /\b(Vollkasko|Teilkasko)\b/i,
    ],
    normalize: (value) => value.replace(/\s+/g, " ").replace(/[,;\s]+$/, ""),
  },
  {
    key: "annualConsumptionKwh",
    confidence: 0.8,
    patterns: [
      /(?:Jahresverbrauch|Gesamtverbrauch|Jahresarbeit|Verbrauch|годишно потребление|потребление)[^\d\n]{0,30}?(\d{1,3}(?:\.\d{3})+|\d{3,6})(?:,\d+)?\s*kWh/i,
    ],
    normalize: (value) => value.replace(/\./g, ""),
  },
  {
    key: "workingPriceCtKwh",
    confidence: 0.8,
    patterns: [
      /(?:Arbeitspreis|Verbrauchspreis|Energiepreis|работна цена|цена за kWh)[^\d\n]{0,25}(\d{1,2}(?:,\d{1,4})?)\s*(?:ct|Cent)\s*\/?\s*kWh/i,
    ],
  },
  {
    key: "basePriceEurYear",
    confidence: 0.8,
    patterns: [
      /(?:Grundpreis|Grundgeb[üu]hr|Jahresgrundpreis|базова цена|базова такса)[^\d\n]{0,25}(\d{1,4}(?:,\d{1,2})?)\s*(?:€|EUR|Euro)\s*\/?\s*(?:Jahr|a\b|год)/i,
    ],
  },
  {
    key: "contractEnd",
    confidence: 0.8,
    patterns: [
      /(?:Vertragsende|Laufzeitende|Erstlaufzeit bis|Mindestvertragslaufzeit bis|Laufzeit bis|Vertrag l[äa]uft bis|край на договора|валиден до)\s*[:\-]?\s*(\d{1,2}\.\d{1,2}\.(?:\d{4}|\d{2}))\b/i,
    ],
  },
]

/** German/Bulgarian postal-address line: "Musterstraße 12, 10115 Berlin". */
const ADDRESS_LINE = /\b([A-ZÄÖÜ][\wÄÖÜäöüß.\-]+(?:straße|strasse|str\.|weg|allee|platz|gasse|ring|damm)\s+\d+[a-z]?)\b[,\s]+(\d{4,5})\s+([A-ZÄÖÜ][\wÄÖÜäöüß.\- ]{1,59})/
const NAME_LINE = /(?:Name|Inhaber|Kunde|Kundin|Name des Kunden|Име|име на клиент)\s*[:\-]?\s*([A-ZÄÖÜ][\wÄÖÜäöüß.\-]+)\s+([A-ZÄÖÜ][\wÄÖÜäöüß.\-]+)/

function findLabelField(pages: OcrPage[], matcher: Matcher): ExtractedField {
  for (const page of pages) {
    for (const raw of page.text.split(LINE_SPLIT)) {
      const line = cleanLine(raw)
      if (!line) continue
      for (const pattern of matcher.patterns) {
        const match = pattern.exec(line)
        if (match && match[1]) {
          const value = matcher.normalize ? matcher.normalize(match[1].trim()) : match[1].trim()
          if (value) return { key: matcher.key, value, confidence: matcher.confidence, page: page.pageNo, evidence: line }
        }
      }
    }
  }
  return { key: matcher.key, value: null, confidence: 0, page: null, evidence: null }
}

function findAddress(pages: OcrPage[]): ExtractedField {
  for (const page of pages) {
    for (const raw of page.text.split(LINE_SPLIT)) {
      const line = cleanLine(raw)
      const match = ADDRESS_LINE.exec(line)
      if (match) {
        const value = `${match[1]}, ${match[2]} ${match[3].trim()}`
        return { key: "address", value, confidence: 0.7, page: page.pageNo, evidence: line }
      }
    }
  }
  return { key: "address", value: null, confidence: 0, page: null, evidence: null }
}

function findName(pages: OcrPage[]): { first: ExtractedField; last: ExtractedField } {
  for (const page of pages) {
    for (const raw of page.text.split(LINE_SPLIT)) {
      const line = cleanLine(raw)
      const match = NAME_LINE.exec(line)
      if (match) {
        return {
          first: { key: "firstName", value: match[1].trim(), confidence: 0.6, page: page.pageNo, evidence: line },
          last: { key: "lastName", value: match[2].trim(), confidence: 0.6, page: page.pageNo, evidence: line },
        }
      }
    }
  }
  const empty = (key: ExtractedFieldKey): ExtractedField => ({ key, value: null, confidence: 0, page: null, evidence: null })
  return { first: empty("firstName"), last: empty("lastName") }
}

/** The postcode is read from the address line already found; nothing is guessed. */
function derivePostcode(address: ExtractedField): ExtractedField {
  const plz = address.value ? /\b(\d{5})\b/.exec(address.value)?.[1] : undefined
  if (!plz) return { key: "postcode", value: null, confidence: 0, page: null, evidence: null }
  return { key: "postcode", value: plz, confidence: 0.8, page: address.page, evidence: address.evidence }
}

/**
 * Extracts every field from the OCR pages. Order in the result follows
 * `EXTRACTED_FIELD_KEYS`. Fields absent from the document come back as
 * `value: null` so the caller never shows an invented value.
 */
export function extractFields(pages: OcrPage[]): ExtractedField[] {
  const usable = pages.filter((page) => page.text.trim().length > 0)
  const name = findName(usable)
  const address = findAddress(usable)
  const byKey = new Map<ExtractedFieldKey, ExtractedField>([
    ["firstName", name.first],
    ["lastName", name.last],
    ["address", address],
    ["postcode", derivePostcode(address)],
  ])
  for (const matcher of MATCHERS) byKey.set(matcher.key, findLabelField(usable, matcher))
  const empty = (key: ExtractedFieldKey): ExtractedField => ({ key, value: null, confidence: 0, page: null, evidence: null })
  return EXTRACTED_FIELD_KEYS.map((key) => byKey.get(key) ?? empty(key))
}
