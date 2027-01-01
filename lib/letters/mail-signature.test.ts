import { describe, expect, it } from "vitest"
import { hasHorizonSignature, horizonSignature, withHorizonSignature } from "./mail-signature"
import { OUTGOING_MAX_BODY, remainingPlaceholders } from "./outgoing-mail"

describe("mail signature", () => {
  it("is a neutral German origin line with a link and no placeholder", () => {
    const line = horizonSignature("https://horizon-platform.de")
    expect(line).toBe("Gesendet über die Plattform HORIZON: https://horizon-platform.de")
    expect(remainingPlaceholders(line)).toEqual([])
  })

  it("appends once and never twice", () => {
    const once = withHorizonSignature("Sehr geehrte Damen und Herren,\n\nMit freundlichen Grüßen\nA. B.\n", "https://horizon-platform.de")
    expect(once.endsWith("horizon-platform.de")).toBe(true)
    expect(hasHorizonSignature(once)).toBe(true)
    expect(withHorizonSignature(once)).toBe(once)
  })

  it("leaves an empty text empty and stays far below the body limit", () => {
    expect(withHorizonSignature("  \n")).toBe("")
    expect(horizonSignature().length).toBeLessThan(OUTGOING_MAX_BODY / 100)
  })
})
