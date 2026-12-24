import { describe, expect, it } from "vitest"
import { buildJobSearchSources, cleanJobSearchTerm, hasJobSearchTerms } from "./search-links"

describe("job search links", () => {
  it("fills the search of the Bundesagentur with the person's words", () => {
    const [ba, ...rest] = buildJobSearchSources({ what: "Koch", where: "Berlin" })
    expect(rest).toHaveLength(0)
    expect(new URL(ba.href).origin + new URL(ba.href).pathname).toBe("https://www.arbeitsagentur.de/jobsuche/suche")
    expect(new URL(ba.href).searchParams.get("was")).toBe("Koch")
    expect(new URL(ba.href).searchParams.get("wo")).toBe("Berlin")
  })

  it("encodes special characters instead of passing them through", () => {
    const [ba] = buildJobSearchSources({ what: "Küche & Service/#1?x=1", where: "Düsseldorf" })
    const url = new URL(ba.href)
    expect(url.hostname).toBe("www.arbeitsagentur.de")
    expect(url.searchParams.get("was")).toBe("Küche & Service/#1?x=1")
    expect(url.hash).toBe("")
  })

  it("leaves empty fields out", () => {
    const [ba] = buildJobSearchSources({ what: "  ", where: "" })
    expect(new URL(ba.href).searchParams.has("was")).toBe(false)
  })

  it("cleans, collapses and caps the terms", () => {
    expect(cleanJobSearchTerm("  a \n\t b\u0000c ")).toBe("a b c")
    expect(cleanJobSearchTerm("x".repeat(500))).toHaveLength(80)
    expect(cleanJobSearchTerm(42)).toBe("")
  })

  it("needs at least one term", () => {
    expect(hasJobSearchTerms({ what: "", where: " " })).toBe(false)
    expect(hasJobSearchTerms({ what: "", where: "Köln" })).toBe(true)
  })
})
