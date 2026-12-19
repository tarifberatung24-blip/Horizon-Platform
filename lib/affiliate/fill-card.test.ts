import { describe, expect, it } from "vitest"
import type { ExtractedField, ExtractedFieldKey } from "../scanner/field-extraction"
import { buildFillCard, detectFillProduct, fillCardCopyText, fillProductPath, hasFillValues } from "./fill-card"

const field = (key: ExtractedFieldKey, value: string | null, confidence = 0.8): ExtractedField => ({
  key,
  value,
  confidence: value === null ? 0 : confidence,
  page: value === null ? null : 1,
  evidence: value === null ? null : `${key}: ${value}`,
})

describe("buildFillCard", () => {
  it("orders Kfz rows like the calculator and leaves missing values empty", () => {
    const rows = buildFillCard("kfz", [field("tsn", "AKP"), field("hsn", "0603")])
    expect(rows.map((row) => row.key)).toEqual([
      "hsn", "tsn", "firstRegistration", "licensePlate", "holderName", "sfClass", "coverageType",
    ])
    expect(rows[0]).toMatchObject({ labelDe: "HSN", value: "0603", needsCheck: false })
    const missing = rows.find((row) => row.key === "sfClass")
    expect(missing).toMatchObject({ value: null, needsCheck: true })
    expect(missing?.labelDe).toContain("SF-Klasse")
    expect(missing?.labelBg.length).toBeGreaterThan(0)
  })

  it("flags values below the confidence floor", () => {
    const rows = buildFillCard("strom", [field("postcode", "10115", 0.7), field("annualConsumptionKwh", "3500", 0.8)])
    expect(rows.find((row) => row.key === "postcode")?.needsCheck).toBe(true)
    expect(rows.find((row) => row.key === "annualConsumptionKwh")?.needsCheck).toBe(false)
  })

  it("lets a poor page confidence lower, never raise, a field's confidence", () => {
    const low = buildFillCard("gas", [field("postcode", "10115", 0.9)], 0.5)
    expect(low.find((row) => row.key === "postcode")?.needsCheck).toBe(true)
    const high = buildFillCard("gas", [field("postcode", "10115", 0.6)], 1)
    expect(high.find((row) => row.key === "postcode")?.needsCheck).toBe(true)
  })

  it("never invents a value for an empty scan", () => {
    const rows = buildFillCard("strom", [])
    expect(rows.every((row) => row.value === null && row.needsCheck)).toBe(true)
    expect(hasFillValues(rows)).toBe(false)
  })

  it("uses the same rows for Strom and Gas", () => {
    expect(buildFillCard("gas", []).map((row) => row.key)).toEqual(buildFillCard("strom", []).map((row) => row.key))
  })
})

describe("detectFillProduct", () => {
  it("recognises a Kfz registration or policy", () => {
    expect(detectFillProduct("Zulassungsbescheinigung Teil I\nHSN 0603 TSN AKP")).toBe("kfz")
    expect(detectFillProduct("Versicherungsschein Kfz-Haftpflicht Vollkasko SF 12")).toBe("kfz")
  })

  it("recognises an electricity or gas bill", () => {
    expect(detectFillProduct("Stromrechnung Jahresverbrauch 3.500 kWh Arbeitspreis 32 ct/kWh")).toBe("strom")
    expect(detectFillProduct("Erdgas Jahresabrechnung Verbrauch 12.000 kWh Brennwert Grundpreis")).toBe("gas")
  })

  it("returns null for unrelated or empty text", () => {
    expect(detectFillProduct("Bescheid Jobcenter Mitwirkung Frist")).toBeNull()
    expect(detectFillProduct("Ihr Verbrauch war hoch.")).toBeNull()
    expect(detectFillProduct("")).toBeNull()
  })
})

describe("fillProductPath", () => {
  it("points to the calculator anchor", () => {
    expect(fillProductPath("kfz")).toBe("/angebote/kfz#calculator")
  })
})

describe("fillCardCopyText", () => {
  it("lists only filled rows in order and skips empty ones", () => {
    const rows = buildFillCard("kfz", [field("hsn", "0603"), field("tsn", "AKP")])
    expect(fillCardCopyText(rows)).toBe("HSN: 0603\nTSN: AKP")
    expect(fillCardCopyText(buildFillCard("kfz", []))).toBe("")
  })
})
