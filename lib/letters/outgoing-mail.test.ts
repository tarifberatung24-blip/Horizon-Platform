import { describe, expect, it } from "vitest"
import { defaultSubject, proposedSubject, remainingPlaceholders, safeAttachmentName, sanitizeSubject } from "./outgoing-mail"

describe("outgoing mail helpers", () => {
  it("finds the placeholders the generator leaves", () => {
    expect(remainingPlaceholders("Sehr geehrte Damen und Herren,\n[Name], [Your Address], [Name]")).toEqual(["[Name]", "[Your Address]"])
    expect(remainingPlaceholders("Alles ausgefüllt.")).toEqual([])
  })
  it("keeps the subject on one line", () => {
    expect(sanitizeSubject("Anfrage\r\nBcc: x@y.de")).toBe("Anfrage Bcc: x@y.de")
  })
  it("makes a header-safe file name", () => {
    expect(safeAttachmentName('a"b\r\nc.pdf', "document.pdf")).toBe("abc.pdf")
    expect(safeAttachmentName("…", "document.pdf")).toBe("document.pdf")
  })
  it("proposes a German subject by recipient type", () => {
    expect(defaultSubject("Jobcenter")).toBe("Anfrage an das Jobcenter")
    expect(defaultSubject("x")).toBe("Mein Anliegen")
  })
})

describe("proposedSubject", () => {
  it("keeps a usable subject and removes label, quotes and line breaks", () => {
    expect(proposedSubject("Heizung defekt – Bitte um Reparatur")).toBe("Heizung defekt – Bitte um Reparatur")
    expect(proposedSubject('Betreff: "Kaffee am Samstag?"')).toBe("Kaffee am Samstag?")
    expect(proposedSubject("Bitte\r\nBcc: x")).toBe("Bitte Bcc: x")
  })
  it("drops one that cannot be sent as it is", () => {
    for (const bad of [undefined, 5, "", "Vertrag [Nummer]", "Молба за ремонт", "a".repeat(101)]) expect(proposedSubject(bad)).toBe("")
  })
})
