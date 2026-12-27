import { PAGE_CONFIDENCE_FLOOR } from "../documents/extraction-contract"
import type { ExtractedField, ExtractedFieldKey } from "../scanner/field-extraction"

/**
 * "Fill card": the scanned values, ordered like the fields of the partner's
 * calculator, so the customer can copy them over. Pure and dependency-free.
 *
 * Contract (same as the scanner): nothing is invented. A field the document did
 * not contain stays `value: null` and is shown empty; a value read with low
 * confidence is flagged `needsCheck` so the customer verifies it first.
 */

export const FILL_PRODUCTS = ["kfz", "strom", "gas"] as const
export type FillProduct = (typeof FILL_PRODUCTS)[number]

export type FillRow = {
  key: ExtractedFieldKey
  labelDe: string
  labelBg: string
  value: string | null
  needsCheck: boolean
}

type RowSpec = { key: ExtractedFieldKey; labelDe: string; labelBg: string }

const ENERGY_ROWS: readonly RowSpec[] = [
  { key: "postcode", labelDe: "Postleitzahl (PLZ)", labelBg: "Пощенски код на адреса, където се ползва токът/газът" },
  { key: "annualConsumptionKwh", labelDe: "Jahresverbrauch (kWh)", labelBg: "Годишно потребление в kWh от последната годишна сметка" },
  { key: "providerName", labelDe: "Aktueller Anbieter", labelBg: "Текущ доставчик" },
  { key: "workingPriceCtKwh", labelDe: "Arbeitspreis (ct/kWh)", labelBg: "Работна цена: цена за един kWh в цент" },
  { key: "basePriceEurYear", labelDe: "Grundpreis (€/Jahr)", labelBg: "Базова цена: годишна такса в евро" },
  { key: "contractEnd", labelDe: "Vertragsende", labelBg: "Край на договора (дата)" },
]

const ROWS: Record<FillProduct, readonly RowSpec[]> = {
  kfz: [
    { key: "hsn", labelDe: "HSN", labelBg: "HSN: 4-цифрен код на производителя" },
    { key: "tsn", labelDe: "TSN", labelBg: "TSN: 3-знаков код на типа" },
    { key: "firstRegistration", labelDe: "Erstzulassung", labelBg: "Дата на първа регистрация" },
    { key: "licensePlate", labelDe: "Kennzeichen", labelBg: "Регистрационен номер" },
    { key: "holderName", labelDe: "Halter / Versicherungsnehmer", labelBg: "Притежател на автомобила" },
    { key: "sfClass", labelDe: "SF-Klasse (Schadenfreiheitsklasse)", labelBg: "SF-клас: клас безаварийност от текущата полица" },
    { key: "coverageType", labelDe: "Versicherungsumfang", labelBg: "Вид покритие (Haftpflicht, Teilkasko, Vollkasko)" },
  ],
  strom: ENERGY_ROWS,
  gas: ENERGY_ROWS,
}

/**
 * Rows for one product in calculator order. `pageConfidence` (optional, 0-1) is
 * the OCR confidence of the page; it can only lower a field's confidence.
 */
export function buildFillCard(
  product: FillProduct,
  fields: readonly ExtractedField[],
  pageConfidence?: number,
): FillRow[] {
  const byKey = new Map(fields.map((field) => [field.key, field]))
  return ROWS[product].map((spec) => {
    const field = byKey.get(spec.key)
    const value = typeof field?.value === "string" && field.value.trim() ? field.value.trim() : null
    const confidence = Math.min(field?.confidence ?? 0, pageConfidence ?? 1)
    return {
      key: spec.key,
      labelDe: spec.labelDe,
      labelBg: spec.labelBg,
      value,
      needsCheck: value === null || confidence < PAGE_CONFIDENCE_FLOOR,
    }
  })
}

/** True when at least one value was actually read from the document. */
export function hasFillValues(rows: readonly FillRow[]): boolean {
  return rows.some((row) => row.value !== null)
}

const KFZ_STRONG = /(?:Zulassungsbescheinigung|Fahrzeugschein|Fahrzeugbrief|Herstellerschl[üu]ssel|Typschl[üu]ssel|\bHSN\b|\bTSN\b|Schadenfreiheitsklasse|Vollkasko|Teilkasko|Kfz-?\s?(?:Versicherung|Haftpflicht))/gi
const ENERGY_TOKENS = [
  /kWh/i,
  /Arbeitspreis/i,
  /Grundpreis/i,
  /Z[äa]hlernummer|Z[äa]hlerstand/i,
  /MaLo|Marktlokation/i,
  /Jahresabrechnung|Verbrauchsabrechnung|Stromrechnung|Gasrechnung/i,
  /Energieversorger|Netzbetreiber|Lieferant/i,
]
const GAS_HINT = /Erdgas|Gasverbrauch|Gasz[äa]hler|Gasrechnung|Brennwert|Zustandszahl|m³|\bGas\b/gi
const STROM_HINT = /Strom|Stromz[äa]hler|Stromrechnung|Elektrizit[äa]t|Ökostrom/gi

/**
 * Rule-based, deterministic product detection from already-read text. No model
 * call. Returns null unless the text clearly belongs to a Kfz or energy document.
 */
export function detectFillProduct(text: string): FillProduct | null {
  const value = typeof text === "string" ? text : ""
  if (!value.trim()) return null
  const kfz = new Set((value.match(KFZ_STRONG) ?? []).map((token) => token.toLowerCase())).size
  const energy = ENERGY_TOKENS.filter((pattern) => pattern.test(value)).length
  if (kfz >= 1 && kfz >= energy) return "kfz"
  if (energy >= 2) {
    const gas = (value.match(GAS_HINT) ?? []).length
    const strom = (value.match(STROM_HINT) ?? []).length
    return gas > strom ? "gas" : "strom"
  }
  return null
}

/** One "label: value" line per filled row, in calculator order, for a single paste or a note. */
export function fillCardCopyText(rows: readonly { labelDe: string; value: string | null }[]): string {
  return rows
    .filter((row) => row.value !== null && row.value.trim() !== "")
    .map((row) => `${row.labelDe}: ${row.value}`)
    .join("\n")
}

export function fillProductPath(product: FillProduct): string {
  return `/angebote/${product}#calculator`
}
