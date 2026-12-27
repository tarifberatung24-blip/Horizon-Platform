import { readFileSync } from "node:fs"
import { describe, expect, it } from "vitest"

describe("contract review copy keys", () => {
  it("every step and risk key used by review.ts exists in both languages", () => {
    const source = readFileSync("lib/horizon/contracts/review.ts", "utf8")
    const keys = [...source.matchAll(/(?:titleKey|detailKey): "([A-Za-z]+)"/g)].map((m) => m[1])
    expect(keys.length).toBeGreaterThan(10)
    for (const file of ["messages/bg.json", "messages/de.json"]) {
      const text = readFileSync(file, "utf8")
      const missing = [...new Set(keys)].filter((key) => !text.includes(`"${key}"`))
      expect(missing, file).toEqual([])
    }
  })
})
