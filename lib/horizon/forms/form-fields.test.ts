import { describe, expect, it } from "vitest"
import { parseFormText } from "./form-fields"

const NOW = new Date("2026-12-24T10:00:00Z")

describe("parseFormText kindergeld", () => {
  it("reads child name and birth date from an invented birth certificate (one-line OCR)", () => {
    const text = "Standesamt Musterstadt Geburtsurkunde Nr. 123/2024 Vorname(n): Anna Familienname: Beispiel Geburtsdatum: 14.03.2024 Geburtsort: Musterstadt"
    expect(parseFormText("kindergeld", text, NOW)).toEqual({ childBirthDate: "2024-03-14", childName: "Anna Beispiel" })
  })

  it("reads applicant and address from an invented registration certificate", () => {
    const text = "Meldebescheinigung Vorname: Ivan Familienname: Testov Musterstraße 12a 10115 Berlin Wohnung seit 01.01.2025"
    expect(parseFormText("kindergeld", text, NOW)).toEqual({ firstName: "Ivan", lastName: "Testov", address: "Musterstraße 12a, 10115 Berlin" })
  })

  it("rejects an impossible or implausible date", () => {
    expect(parseFormText("kindergeld", "Geburtsdatum: 31.02.2024", NOW).childBirthDate).toBeUndefined()
    expect(parseFormText("kindergeld", "Geburtsdatum: 01.01.1980", NOW).childBirthDate).toBeUndefined()
    expect(parseFormText("kindergeld", "Geburtsdatum: 01.01.2030", NOW).childBirthDate).toBeUndefined()
  })

  it("returns nothing for unrelated text", () => {
    expect(parseFormText("kindergeld", "Danke für Ihre Bestellung", NOW)).toEqual({})
  })
})

describe("parseFormText steuer", () => {
  it("reads the year and employment from an invented wage tax statement", () => {
    const text = "Ausdruck der elektronischen Lohnsteuerbescheinigung für 2025 Bruttoarbeitslohn 31.200,00 EUR Arbeitgeber Muster GmbH Bescheinigungszeitraum 01.01.-31.12.2025"
    expect(parseFormText("steuer", text, NOW)).toEqual({ taxYear: "2025", grossWage: "31200.00" })
  })

  it("falls back to the most frequent plausible year", () => {
    const text = "Einkommensteuerbescheid erlassen am 02.06.2026 für 2025 Zahlung bis 2025 Steuer 2025"
    expect(parseFormText("steuer", text, NOW).taxYear).toBe("2025")
  })

  it("ignores years outside the plausible range", () => {
    expect(parseFormText("steuer", "Steuerjahr 2099", NOW).taxYear).toBeUndefined()
  })
})

describe("parseFormText steuer amounts", () => {
  it("reads gross wage and withheld wage tax from a one-line OCR text", () => {
    const text = "Lohnsteuerbescheinigung 2025 3. Bruttoarbeitslohn einschl. Sachbezüge ohne 9. und 10. 45.123,45 EUR 4. Einbehaltene Lohnsteuer von 3. 6.012,00 EUR 5. Einbehaltener Solidaritätszuschlag 0,00"
    expect(parseFormText("steuer", text, NOW)).toMatchObject({ grossWage: "45123.45", wageTax: "6012.00" })
  })
})

describe("parseFormText steuer amounts in other print styles", () => {
  it.each([
    ["Lohnsteuerbescheinigung 2025 Bruttoarbeitslohn 41 500,00 EUR einbehaltene Lohnsteuer 6 200,00 EUR", "41500.00", "6200.00"],
    ["Lohnsteuerbescheinigung 2025 Brutto-Arbeitslohn 41,500.00 EUR einbehaltene Lohnsteuer 6,200.00 EUR", "41500.00", "6200.00"],
    ["Lohnsteuerbescheinigung 2025 Bruttoarbeitslohn: 41.500 € Einbehaltene Lohnsteuer: 6.200 €", "41500.00", "6200.00"],
    ["Lohnsteuerbescheinigung 2025 Bruttoarbeits lohn 41500,00 einbehaltene Lohn steuer 6200,00", "41500.00", "6200.00"],
  ])("reads %s", (text, gross, tax) => {
    expect(parseFormText("steuer", text, NOW)).toMatchObject({ grossWage: gross, wageTax: tax })
  })
})

describe("parseFormText steuer with garbled labels", () => {
  it("reads gross wage and tax from a scan whose labels are damaged", () => {
    const text = "Ausdruck Lohnsteuerbescheinigung 2025 Zeitraum 01.01.-31.12. Brut oarbeitslohn 27.650,00 EUR Lohnsteuer 2.980,00 EUR Solidaritaetszuschlag 0,00"
    expect(parseFormText("steuer", text, NOW)).toMatchObject({ taxYear: "2025", grossWage: "27650.00", wageTax: "2980.00", _uncertain: "grossWage,wageTax" })
  })
  it("reads a decimal comma that OCR turned into a dot", () => {
    const text = "Lohnsteuerbescheinigung 2025 Bruttoarbeitslohn 52.300.00 einbehaltene Lohnsteuer 9.450.00"
    expect(parseFormText("steuer", text, NOW)).toMatchObject({ grossWage: "52300.00", wageTax: "9450.00" })
  })
})

describe("detectFormKind", () => {
  it("sends a wage tax statement to the tax return and a certificate to Kindergeld", async () => {
    const { detectFormKind } = await import("./form-fields")
    expect(detectFormKind("Ausdruck der elektronischen Lohnsteuerbescheinigung 2025")).toBe("steuer")
    expect(detectFormKind("Geburtsurkunde Nr. 12/2026 Vornamen Mia")).toBe("kindergeld")
    expect(detectFormKind("Meldebescheinigung Hauptstraße 4")).toBe("kindergeld")
  })
  it("leaves official letters alone", async () => {
    const { detectFormKind } = await import("./form-fields")
    expect(detectFormKind("Familienkasse Bescheid über Kindergeld, Aktenzeichen 123, Frist 14 Tage")).toBeNull()
    expect(detectFormKind("Steuerbescheid 2024 Einspruch binnen eines Monats")).toBeNull()
  })
})
