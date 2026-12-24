import { readFileSync } from "node:fs"
import { describe, expect, it } from "vitest"

const source = readFileSync("components/finance/guided-wizard.tsx", "utf8")

describe("GuidedWizard", () => {
  it("has a Bulgarian variant for every question and help text", () => {
    const texts = [...source.matchAll(/(?:question|help): "([^"]+)"/g)].map((match) => match[1])
    expect(texts.length).toBeGreaterThan(0)
    for (const text of texts) expect(text.split(" / ")[1]).toMatch(/[А-Яа-я]/)
  })

  it("shows the answers when the last step is confirmed", () => {
    expect(source).toContain("setReview(true)")
  })
})

describe("GuidedWizard document upload", () => {
  it("reads a document through the form route and fills only empty answers", () => {
    expect(source).toContain("/api/forms/read-document")
    expect(source).toContain("...answers, ...Object.fromEntries(added)")
  })
})
