import { describe, expect, it } from "vitest"
import { parseBillText } from "./bill-fields"

describe("parseBillText", () => {
  it("reads consumption, monthly payment, postcode and energy type", () => {
    const f = parseBillText("Stadtwerke Musterstadt GmbH\n12345 Musterstadt\nJahresabrechnung Strom\nJahresverbrauch: 3.450 kWh\nMonatlicher Abschlag 85,50 EUR")
    expect(f).toMatchObject({ annualConsumption: "3450", monthlyPayment: "85.50", postcode: "12345", energyType: "Strom", provider: "Stadtwerke Musterstadt GmbH" })
  })
  it("copes with OCR text on a single line and with gas bills", () => {
    const f = parseBillText("Nordlicht Energie AG Hafenstraße 12 20457 Hamburg Erdgas Jahresrechnung Gesamtverbrauch 12.800 kWh Ihr Abschlag 142,50 Euro monatlich")
    expect(f).toMatchObject({ energyType: "Gas", provider: "Nordlicht Energie AG", annualConsumption: "12800", monthlyPayment: "142.50" })
  })
  it("leaves unknown fields empty and ignores implausible values", () => {
    expect(parseBillText("Verbrauch 5 kWh")).toEqual({})
  })
})
