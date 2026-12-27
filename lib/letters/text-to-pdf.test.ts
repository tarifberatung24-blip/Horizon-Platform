import { describe, expect, it, vi } from "vitest"

vi.mock("server-only", () => ({}))

import { textToPdf } from "./text-to-pdf"
import { extractPdfPages } from "@/lib/office/workflow/pdf-extraction"

const letter = (n: number) =>
  Array.from({ length: n }, (_, i) => `Absatz ${i + 1}: Bitte zahlen Sie den Betrag von 87,40 EUR bis zum 15.01.2027 auf das Konto der Stadtwerke Köln. Моля, платете сумата до срока.`).join("\n")

describe("textToPdf", () => {
  it.each([5, 40, 120])("makes a readable PDF from a %i-paragraph letter", async (paragraphs) => {
    const text = letter(paragraphs)
    const bytes = await textToPdf(text)
    expect(Buffer.from(bytes.slice(0, 5)).toString()).toBe("%PDF-")
    const pages = await extractPdfPages(bytes)
    expect(pages.length).toBeGreaterThanOrEqual(paragraphs > 100 ? 4 : 1)
    const read = pages.map((page) => page.text).join(" ")
    expect(read).toContain("87,40 EUR")
    expect(read).toContain("15.01.2027")
    expect(read).toContain("Stadtwerke Köln")
    expect(read).toContain("платете")
  })
})
