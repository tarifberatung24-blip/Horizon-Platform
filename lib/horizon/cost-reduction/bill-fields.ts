/**
 * Pulls the few values the energy check asks for out of the text of an
 * electricity/gas bill. Plain patterns, no AI: the text never leaves our server.
 * Anything not found stays undefined so the person fills it in themselves.
 */
export type BillFields = {
  energyType?: "Strom" | "Gas"
  provider?: string
  postcode?: string
  annualConsumption?: string
  monthlyPayment?: string
}

const NUM = String.raw`(\d{1,3}(?:\.\d{3})+|\d+)(?:,(\d{1,2}))?`

function toPlain(whole: string, cents?: string): string {
  const n = whole.replace(/\./g, "")
  return cents ? `${n}.${cents.padEnd(2, "0")}` : n
}

export function parseBillText(text: string): BillFields {
  const out: BillFields = {}
  const flat = text.replace(/[ \t]+/g, " ")

  const kwh =
    flat.match(new RegExp(String.raw`(?:Jahres|Gesamt)verbrauch[^\d\n]{0,40}${NUM}\s*kWh`, "i")) ??
    flat.match(new RegExp(String.raw`Verbrauch[^\d\n]{0,40}${NUM}\s*kWh`, "i"))
  if (kwh) {
    const v = Number(toPlain(kwh[1], kwh[2]))
    if (v >= 100 && v <= 100_000) out.annualConsumption = String(Math.round(v))
  }

  const abschlag = flat.match(new RegExp(String.raw`(?:monatliche[rn]?\s+)?Abschlag[^\d\n]{0,40}${NUM}\s*(?:€|EUR|Euro)`, "i"))
  if (abschlag) {
    const v = Number(toPlain(abschlag[1], abschlag[2]))
    if (v >= 5 && v <= 2000) out.monthlyPayment = v.toFixed(2)
  }

  const plz = flat.match(/\b(\d{5})\s+[A-ZÄÖÜ][a-zäöüß]+/)
  if (plz) out.postcode = plz[1]

  const hasStrom = /\bStrom\b|\bkWh\b/i.test(flat)
  const hasGas = /\b(Erd)?gas\b/i.test(flat)
  if (hasStrom && !hasGas) out.energyType = "Strom"
  else if (hasGas && !hasStrom) out.energyType = "Gas"

  const head = text.split("\n").slice(0, 25)
  const prov = head.find((l) => /(Stadtwerke|Energie|GmbH|AG\b|SE\b|Vattenfall|E\.ON|EnBW|RWE)/i.test(l) && l.trim().length <= 60)
  if (prov) out.provider = prov.trim()

  return out
}
