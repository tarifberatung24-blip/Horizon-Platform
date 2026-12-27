import { describe, expect, it } from "vitest"
import { formatDateOnly } from "./format"

describe("formatDateOnly", () => {
  it("formats ISO dates as dd.mm.yyyy", () => {
    expect(formatDateOnly("2027-01-05")).toBe("05.01.2027")
    expect(formatDateOnly("2027-01-05T08:00:00.000Z")).toBe("05.01.2027")
  })

  it("leaves other text alone", () => {
    expect(formatDateOnly("due")).toBe("due")
    expect(formatDateOnly("")).toBe("")
  })
})
