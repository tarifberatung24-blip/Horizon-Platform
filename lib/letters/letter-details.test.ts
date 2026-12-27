import { describe, expect, it } from "vitest"
import { cleanSenderName, finishLetter, unwrapFilledGaps } from "./letter-details"
import { remainingPlaceholders } from "./outgoing-mail"

describe("finishLetter", () => {
  it("removes the paper header the owner had to fill in and signs with the name", () => {
    const raw =
      "[Name]\n[Your Address]\n[Date]\nKundennummer: [Customer Number]\n\nSehr geehrte Damen und Herren,\n\nich bitte um Aufschub.\n\nMit freundlichen Grüßen\n\n[Name]"
    expect(finishLetter(raw, "Ivan Petrov")).toBe(
      "Sehr geehrte Damen und Herren,\n\nich bitte um Aufschub.\n\nMit freundlichen Grüßen\n\nIvan Petrov",
    )
  })

  it("handles the header on one line, a town before the date and details below the signature", () => {
    const raw = "[Name], [Your Address]\nBerlin, den [Date]\n\nHallo Peter,\n\ndas ist ein Test.\n\nViele Grüße\n[Your Name]\n[Your Address], [Customer Number]"
    const letter = finishLetter(raw, "Ivan Petrov")
    expect(letter).toBe("Hallo Peter,\n\ndas ist ein Test.\n\nViele Grüße\nIvan Petrov")
  })

  it("does the same in the Bulgarian translation", () => {
    const raw = "[Име]\n[Вашият адрес]\n[Дата]\n\nУважаеми госпожи и господа,\n\nмоля за отсрочка.\n\nС уважение,\n[Име]"
    expect(finishLetter(raw, "Ivan Petrov")).toBe("Уважаеми госпожи и господа,\n\nмоля за отсрочка.\n\nС уважение,\nIvan Petrov")
  })

  it("never greets the recipient with the sender's name", () => {
    expect(finishLetter("Hallo [Name],\n\nTest.\n\nViele Grüße\n[Name]", "Ivan Petrov")).toBe("Hallo,\n\nTest.\n\nViele Grüße\nIvan Petrov")
    expect(finishLetter("Sehr geehrte/r [Name],\n\nTest.", "Ivan")).toContain("Sehr geehrte Damen und Herren,")
  })

  it("adds a missing signature after the closing", () => {
    expect(finishLetter("Hallo Peter,\n\nTest.\n\nViele Grüße", "Ivan Petrov")).toBe("Hallo Peter,\n\nTest.\n\nViele Grüße\nIvan Petrov")
  })

  it("keeps a gap in a sentence open and leaves one name gap when the name is unknown", () => {
    const letter = finishLetter("[Date]\n\nSehr geehrte Damen und Herren,\n\nich kündige zum [Datum].\n\nMit freundlichen Grüßen\n[Your Name]", null)
    expect(remainingPlaceholders(letter)).toEqual(["[Datum]", "[Name]"])
  })

  it("replaces a signature written as the words 'Ihr Name'", () => {
    for (const end of ["\n\nIhr Name", "\n(Ihr Name)", " Ihr Name", "\n**Vor- und Nachname**"]) {
      expect(finishLetter(`Hallo,\n\nTest.\n\nMit freundlichen Grüßen${end}`, "Ivan Petrov")).toMatch(/Grüßen\n+Ivan Petrov$/)
    }
    expect(remainingPlaceholders(finishLetter("Hallo,\n\nTest.\n\nViele Grüße\nIhr Name", null))).toEqual(["[Name]"])
  })

  it("leaves a finished letter unchanged", () => {
    const letter = "Hallo Peter,\n\nam 3. Januar komme ich.\n\nViele Grüße\nIvan"
    expect(finishLetter(letter, "Ivan Petrov")).toBe(letter)
  })
})

describe("cleanSenderName", () => {
  it("keeps one safe line", () => {
    expect(cleanSenderName("  Ivan\n[Petrov]  ")).toBe("Ivan Petrov")
    expect(cleanSenderName(undefined)).toBe("")
  })
})

describe("unwrapFilledGaps", () => {
  it("drops brackets the user typed into, keeps real gaps", () => {
    expect(unwrapFilledGaps("Am [3. Januar] in [Ort]", ["[Ort]", "[Datum]"])).toBe("Am 3. Januar in [Ort]")
  })
})
