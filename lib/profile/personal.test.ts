import { describe, expect, it } from "vitest"
import { isValidBirthDate, isValidPhone, personalDataSchema } from "./personal"

const today = new Date("2027-01-02T12:00:00Z")

describe("personal data", () => {
  it("accepts a real birth date and rejects impossible or future ones", () => {
    expect(isValidBirthDate("1985-07-31", today)).toBe(true)
    for (const value of ["2000-02-31", "2027-01-03", "1899-12-31", "31.07.1985", ""]) {
      expect(isValidBirthDate(value, today)).toBe(false)
    }
  })

  it("accepts common phone formats and rejects text or too few digits", () => {
    expect(isValidPhone("+49 151 2345678")).toBe(true)
    expect(isValidPhone("0888/12-34-56")).toBe(true)
    expect(isValidPhone("12345")).toBe(false)
    expect(isValidPhone("call me 123456")).toBe(false)
  })

  it("requires both names, allows the optional fields to be cleared or left out", () => {
    expect(personalDataSchema.safeParse({ firstName: " ", lastName: "Петров" }).success).toBe(false)
    expect(personalDataSchema.safeParse({ firstName: "Иван", lastName: "Петров", birthDate: "", phone: "" }).success).toBe(true)
    const parsed = personalDataSchema.parse({ firstName: " Иван ", lastName: "Петров" })
    expect(parsed).toEqual({ firstName: "Иван", lastName: "Петров" })
  })
})
