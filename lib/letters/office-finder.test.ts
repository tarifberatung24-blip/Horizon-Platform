import { describe, expect, it } from "vitest"
import { officeFinderUrl } from "./office-finder"
import { suggestLetterRecipient } from "./reply-draft"

describe("officeFinderUrl", () => {
  it("points to the official finder of the kind of office, or nowhere", () => {
    expect(officeFinderUrl("jobcenter", "")).toContain("arbeitsagentur.de")
    expect(officeFinderUrl("authority", "Finanzamt Köln")).toContain("bzst.de")
    expect(officeFinderUrl(null, "Ausländerbehörde Bonn")).toContain("bamf.de")
    expect(officeFinderUrl("landlord", "Hausverwaltung Meier")).toBeNull()
  })
})

describe("suggestLetterRecipient", () => {
  it("never offers an address that takes no letters", () => {
    expect(suggestLetterRecipient({ sourceText: "noreply@amt.example oder poststelle@amt.example" })).toBe("poststelle@amt.example")
    expect(suggestLetterRecipient({ sourceText: "Datenschutz: datenschutz@kasse.example, no-reply@kasse.example" })).toBeNull()
  })
})
