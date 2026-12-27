import { describe, expect, it } from "vitest"

import { cvSchema, cvToText, emptyCv, emptyJob, isCvReady } from "./cv"

describe("cv", () => {
  it("needs a name and one thing to show", () => {
    expect(isCvReady(emptyCv())).toBe(false)
    expect(isCvReady({ ...emptyCv(), name: "Ivan" })).toBe(false)
    expect(isCvReady({ ...emptyCv(), name: "Ivan", goal: "Schweißer" })).toBe(true)
    expect(isCvReady({ ...emptyCv(), name: "Ivan", jobs: [{ ...emptyJob(), role: "Fahrer" }] })).toBe(true)
  })

  it("renders German sections and leaves empty parts out", () => {
    const text = cvToText({
      ...emptyCv(),
      name: "Ivan Petrov",
      city: "Berlin",
      goal: "Schweißer",
      jobs: [{ employer: "Metal OOD", place: "Sofia, Bulgarien", role: "Schweißer", from: "2015", to: "", tasks: "MAG schweißen\nPläne lesen" }],
      languages: [{ language: "Deutsch", level: "B1" }, { language: "Bulgarisch", level: "native" }],
    })
    expect(text).toContain("Ivan Petrov\nBerlin")
    expect(text).toContain("BERUFSERFAHRUNG\n2015 – heute | Schweißer, Metal OOD | Sofia, Bulgarien\n- MAG schweißen\n- Pläne lesen")
    expect(text).toContain("Deutsch: B1")
    expect(text).toContain("Bulgarisch: Muttersprache")
    expect(text).not.toContain("AUSBILDUNG")
    expect(text).not.toContain("FÜHRERSCHEIN")
  })

  it("rejects unknown keys and too many jobs", () => {
    expect(cvSchema.safeParse({ ...emptyCv(), admin: true }).success).toBe(false)
    expect(cvSchema.safeParse({ ...emptyCv(), jobs: Array.from({ length: 9 }, emptyJob) }).success).toBe(false)
    expect(cvSchema.safeParse(emptyCv()).success).toBe(true)
  })
})
