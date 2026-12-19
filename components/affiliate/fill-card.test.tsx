import { renderToStaticMarkup } from "react-dom/server"
import { describe, expect, it } from "vitest"
import type { FillRow } from "@/lib/affiliate/fill-card"
import { FillCard } from "./fill-card"

const rows: FillRow[] = [
  { key: "hsn", labelDe: "HSN", labelBg: "HSN: 4-цифрен код на производителя", value: "0603", needsCheck: false },
  { key: "sfClass", labelDe: "SF-Klasse", labelBg: "SF-клас", value: null, needsCheck: true },
  { key: "holderName", labelDe: "Halter", labelBg: "Притежател", value: "Max Mustermann", needsCheck: true },
]

describe("FillCard", () => {
  it("renders German label, Bulgarian explanation, editable value and copy buttons", () => {
    const html = renderToStaticMarkup(<FillCard rows={rows} product="kfz" locale="bg" />)
    expect(html).toContain("HSN")
    expect(html).toContain("4-цифрен код на производителя")
    expect(html).toContain('value="0603"')
    expect(html).toContain("Копирай всичко")
    expect(html).toContain("Карта за попълване")
  })

  it("marks doubtful and missing values with the check label and leaves missing ones empty", () => {
    const html = renderToStaticMarkup(<FillCard rows={rows} product="kfz" locale="bg" />)
    expect(html.match(/>провери</g)).toHaveLength(2)
    expect(html).toContain('placeholder="не е намерено — остави полето празно"')
    const input = /<input[^>]*id="fill-kfz-sfClass"[^>]*>/.exec(html)?.[0] ?? ""
    expect(input).toContain('value=""')
  })

  it("is German on the German page", () => {
    const html = renderToStaticMarkup(<FillCard rows={rows} product="kfz" locale="de" variant="glass" />)
    expect(html).toContain("Alles kopieren")
    expect(html).toContain(">prüfen<")
  })
})
