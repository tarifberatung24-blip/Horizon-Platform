import { readFileSync } from "node:fs"
import { describe, expect, it } from "vitest"
import { check24Widgets, fillCardCopy, offerPageCopy } from "./partner-offers-content"

const read = (path: string) => readFileSync(path, "utf8")

describe("Strom / Gas / DSL partner pages", () => {
  it("uses the CHECK24 widget ids and scripts from the partner program", () => {
    expect(check24Widgets.strom).toEqual({
      containerId: "c24pp-power-iframe",
      src: "https://files.check24.net/widgets/auto/1174585/c24pp-power-iframe/power-iframe.js",
    })
    expect(check24Widgets.gas).toEqual({
      containerId: "c24pp-gas-iframe",
      src: "https://files.check24.net/widgets/auto/1174585/c24pp-gas-iframe/gas-iframe.js",
    })
  })

  it("tracks the page and locale and scrolls the widget to the start", () => {
    const page = read("components/affiliate/partner-offer-landing.tsx")
    expect(page).toContain('"data-scrollto": "begin"')
    expect(page).toContain("`horizon_${product}_${locale}`")
  })

  it("never hard-codes the DSL deeplink: it goes through /go/dsl", () => {
    const page = read("components/affiliate/partner-offer-landing.tsx")
    expect(page).toContain('href="/go/dsl"')
    expect(page).toContain('rel="sponsored noopener"')
    for (const file of [page, read("components/affiliate/partner-offers-content.ts")]) {
      expect(file).not.toContain("a.check24.net")
    }
  })

  it("gives every page text in both languages, German without Cyrillic", () => {
    for (const product of ["strom", "gas", "dsl"] as const) {
      expect(JSON.stringify(offerPageCopy[product].de)).not.toMatch(/[а-яА-Я]/)
      expect(JSON.stringify(offerPageCopy[product].bg)).toMatch(/[а-яА-Я]/)
    }
    expect(JSON.stringify(fillCardCopy.de)).not.toMatch(/[а-яА-Я]/)
  })

  it("promises no savings", () => {
    const blob = JSON.stringify(offerPageCopy).toLowerCase()
    expect(blob).not.toMatch(/\d+\s?(?:€|eur|%)/)
    expect(blob).not.toContain("günstigster")
    expect(blob).not.toContain("най-евтин")
  })
})
