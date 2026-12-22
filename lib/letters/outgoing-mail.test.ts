import { describe, expect, it } from "vitest"
import { defaultSubject, remainingPlaceholders, safeAttachmentName, sanitizeSubject } from "./outgoing-mail"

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
