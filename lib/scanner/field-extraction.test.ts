import { describe, expect, it } from "vitest"
import { EXTRACTED_FIELD_KEYS, extractFields, type OcrPage } from "./field-extraction"

const page = (text: string, pageNo = 1): OcrPage => ({ pageNo, text, confidence: 0.9 })

describe("extractFields", () => {
  it("returns every key, with null for fields the document does not contain", () => {
    const fields = extractFields([page("Stadtwerke Musterstadt GmbH")])
    expect(fields.map((f) => f.key)).toEqual([...EXTRACTED_FIELD_KEYS])
    for (const key of ["customerNumber", "contractNumber", "meterNumber", "maloId", "address"]) {
      const field = fields.find((f) => f.key === key)
      expect(field?.value).toBeNull()
      expect(field?.confidence).toBe(0)
      expect(field?.evidence).toBeNull()
    }
  })

  it("reads German labels with their evidence line and page", () => {
    const fields = extractFields([
      page("Kundennummer: 123456789\nVertragsnummer: DE-77/2024\nZählernummer: 1EMH0001234567\nMaLo-ID: DE0001234567890000000000000123456", 2),
    ])
    const get = (key: string) => fields.find((f) => f.key === key)
    expect(get("customerNumber")).toMatchObject({ value: "123456789", page: 2 })
    expect(get("contractNumber")).toMatchObject({ value: "DE-77/2024", page: 2 })
    expect(get("meterNumber")?.value).toBe("1EMH0001234567")
    expect(get("maloId")?.value).toBe("DE0001234567890000000000000123456")
    expect(get("customerNumber")?.evidence).toContain("Kundennummer")
  })

  it("reads Bulgarian labels", () => {
    const fields = extractFields([page("Договор № 55-2024-A\nКлиентски номер: 987654")])
    const get = (key: string) => fields.find((f) => f.key === key)
    expect(get("contractNumber")?.value).toBe("55-2024-A")
    expect(get("customerNumber")?.value).toBe("987654")
  })

  it("reads a postal address", () => {
    const fields = extractFields([page("Musterstraße 12, 10115 Berlin")])
    const address = fields.find((f) => f.key === "address")
    expect(address?.value).toBe("Musterstraße 12, 10115 Berlin")
    expect(address?.confidence).toBeGreaterThan(0)
  })

  it("never invents a value: empty OCR text yields all null", () => {
    const fields = extractFields([page(""), page("   ")])
    expect(fields.every((f) => f.value === null)).toBe(true)
  })

  it("does not confuse a contract number with a customer number", () => {
    const fields = extractFields([page("Kundennummer: 100200\nVertragsnummer: 900800")])
    expect(fields.find((f) => f.key === "customerNumber")?.value).toBe("100200")
    expect(fields.find((f) => f.key === "contractNumber")?.value).toBe("900800")
  })
})

describe("extractFields — Kfz documents", () => {
  const get = (fields: ReturnType<typeof extractFields>, key: string) => fields.find((f) => f.key === key)

  it("reads HSN and TSN from separate labels", () => {
    const fields = extractFields([page("HSN: 0603\nTSN: AKP")])
    expect(get(fields, "hsn")).toMatchObject({ value: "0603", confidence: 0.85 })
    expect(get(fields, "tsn")?.value).toBe("AKP")
  })

  it("reads HSN/TSN from the combined label", () => {
    const fields = extractFields([page("HSN/TSN: 7100 / BAB")])
    expect(get(fields, "hsn")?.value).toBe("7100")
    expect(get(fields, "tsn")?.value).toBe("BAB")
  })

  it("reads first registration, plate, holder, SF class and coverage", () => {
    const fields = extractFields([
      page(
        [
          "Datum der Erstzulassung: 14.03.2019",
          "Amtliches Kennzeichen: B AB 1234",
          "Fahrzeughalter: Max Mustermann",
          "Schadenfreiheitsklasse: SF 12",
          "Versicherungsumfang: Vollkasko mit 500 EUR SB",
        ].join("\n"),
      ),
    ])
    expect(get(fields, "firstRegistration")?.value).toBe("14.03.2019")
    expect(get(fields, "licensePlate")?.value).toBe("B AB 1234")
    expect(get(fields, "holderName")?.value).toBe("Max Mustermann")
    expect(get(fields, "sfClass")?.value).toBe("SF 12")
    expect(get(fields, "coverageType")?.value).toMatch(/^Vollkasko/)
  })

  it("leaves Kfz fields null when the document has none", () => {
    const fields = extractFields([page("Stadtwerke Musterstadt GmbH")])
    for (const key of ["hsn", "tsn", "firstRegistration", "licensePlate", "holderName", "sfClass", "coverageType"]) {
      expect(get(fields, key)?.value).toBeNull()
    }
  })
})

describe("extractFields — Strom/Gas bills", () => {
  const get = (fields: ReturnType<typeof extractFields>, key: string) => fields.find((f) => f.key === key)

  it("reads consumption, working price, base price, contract end and postcode", () => {
    const fields = extractFields([
      page(
        [
          "Musterstraße 12, 10115 Berlin",
          "Jahresverbrauch: 3.500 kWh",
          "Arbeitspreis: 32,45 ct/kWh",
          "Grundpreis: 118,80 € / Jahr",
          "Vertragsende: 31.12.2027",
        ].join("\n"),
      ),
    ])
    expect(get(fields, "postcode")?.value).toBe("10115")
    expect(get(fields, "annualConsumptionKwh")?.value).toBe("3500")
    expect(get(fields, "workingPriceCtKwh")?.value).toBe("32,45")
    expect(get(fields, "basePriceEurYear")?.value).toBe("118,80")
    expect(get(fields, "contractEnd")?.value).toBe("31.12.2027")
  })

  it("does not convert a monthly base price into a yearly one", () => {
    const fields = extractFields([page("Grundpreis: 9,90 € / Monat")])
    expect(get(fields, "basePriceEurYear")?.value).toBeNull()
  })

  it("reads Bulgarian labels for the yearly consumption", () => {
    const fields = extractFields([page("Годишно потребление: 2.800 kWh")])
    expect(get(fields, "annualConsumptionKwh")?.value).toBe("2800")
  })
})
