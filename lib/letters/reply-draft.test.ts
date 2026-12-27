import { describe, expect, it } from "vitest"

import { buildGmailComposeHref, buildMailtoHref, buildOwnMailHref, replyDraftSubject, suggestLetterRecipient, fillKnownDates } from "./reply-draft"

describe("suggestLetterRecipient", () => {
  it("finds the authority address and ignores the user's own email", () => {
    const sourceText = [
      "Max Mustermann",
      "max.mustermann@example.com",
      "",
      "Jobcenter Saarlouis",
      "E-Mail:leistungen@jobcenter-saarlouis.de",
      "Bitte antworten Sie bis zum 20.12.2026.",
    ].join("\n")
    expect(suggestLetterRecipient({ sourceText, senderName: "Jobcenter Saarlouis", ownEmail: "max.mustermann@example.com" }))
      .toBe("leistungen@jobcenter-saarlouis.de")
  })

  it("ignores the user's own address even when it is the only address", () => {
    expect(suggestLetterRecipient({ sourceText: "Kontakt: Max.Mustermann@Example.com", ownEmail: "max.mustermann@example.com" }))
      .toBeNull()
  })

  it("prefers an address matching the sender name when the letter names several", () => {
    const sourceText = "Allgemein: info@example.de · Sachbearbeitung: team@jobcenter-saarlouis.de"
    expect(suggestLetterRecipient({ sourceText, senderName: "Jobcenter Saarlouis", ownEmail: "ich@example.com" }))
      .toBe("team@jobcenter-saarlouis.de")
  })

  it("strips trailing punctuation and deduplicates addresses", () => {
    const sourceText = "Schreiben Sie an poststelle@finanzamt.de. Oder an POSTSTELLE@finanzamt.de."
    expect(suggestLetterRecipient({ sourceText, senderName: "Finanzamt", ownEmail: null }))
      .toBe("poststelle@finanzamt.de")
  })

  it("returns null when the letter names no address", () => {
    expect(suggestLetterRecipient({ sourceText: "Kein Kontakt angegeben.", senderName: "Behörde", ownEmail: "me@example.com" }))
      .toBeNull()
    expect(suggestLetterRecipient({ sourceText: "", senderName: null, ownEmail: null })).toBeNull()
  })
})

describe("reply email draft helpers", () => {
  it("uses the letter subject and falls back to the sender name", () => {
    expect(replyDraftSubject({ subject: "Mitwirkung", senderName: "Jobcenter" })).toBe("Mitwirkung")
    expect(replyDraftSubject({ subject: "  ", senderName: "Jobcenter" })).toBe("Antwort: Jobcenter")
    expect(replyDraftSubject({ subject: null, senderName: null })).toBe("Antwort auf Ihr Schreiben")
  })

  it("never sends a Bulgarian subject and prefers the reply's own Betreff line", () => {
    expect(replyDraftSubject({ subject: "Липсващи документи", senderName: "Джобцентър" })).toBe("Antwort auf Ihr Schreiben")
    expect(replyDraftSubject({ subject: "Липсващи документи", body: "Max Muster\n\n**Betreff: Ihr Schreiben vom 01.12.2026**\n\nSehr geehrte" }))
      .toBe("Ihr Schreiben vom 01.12.2026")
  })

  it("builds a mailto link with recipient, subject and body prefilled", () => {
    const href = buildMailtoHref({
      to: "leistungen@jobcenter.de",
      subject: "Mitwirkung",
      body: "Sehr geehrte Damen und Herren,\n\nanbei die Unterlagen.",
    })
    expect(href).toMatch(/^mailto:leistungen@jobcenter\.de\?/)
    expect(href).toContain("subject=Mitwirkung")
    expect(href).toContain(encodeURIComponent("Sehr geehrte Damen und Herren,\r\n\r\nanbei die Unterlagen."))
  })
})

describe("own mail links", () => {
  const letter = { to: "amt@example.de", subject: "Frist & Zahlung", body: "Grüße\nIvan" }
  it("prefills Gmail's compose window", () => {
    const url = new URL(buildGmailComposeHref(letter))
    expect(url.origin).toBe("https://mail.google.com")
    expect(Object.fromEntries(url.searchParams)).toMatchObject({ to: letter.to, su: letter.subject, body: letter.body })
  })
  it("leaves a long text out of a desktop mailto: link, never on a phone", () => {
    const long = { ...letter, body: "ä".repeat(1_000) }
    expect(buildOwnMailHref(letter, false)).toContain("body=")
    expect(buildOwnMailHref(long, false)).not.toContain("body=")
    expect(buildOwnMailHref(long, false)).toContain("mailto:amt@example.de?subject=Frist%20%26%20Zahlung")
    expect(buildOwnMailHref(long, true)).toContain("body=")
  })
})

describe("fillKnownDates", () => {
  const today = new Date("2026-12-28T10:00:00Z")
  it("uses the letter's own deadline and drops the unknown date of the letter", () => {
    expect(fillKnownDates("vielen Dank für Ihr Schreiben vom [Datum]. Ich zahle bis zum [Datum].", "2027-01-20", today)).toBe("vielen Dank für Ihr Schreiben. Ich zahle bis zum 20.01.2027.")
    expect(fillKnownDates("Казваш, че ще платиш до [дата].", "2027-01-20", today)).toBe("Казваш, че ще платиш до 20.01.2027.")
  })
  it("never puts in a passed or unknown deadline", () => {
    expect(fillKnownDates("Ich zahle bis zum [Datum].", "2026-12-01", today)).toContain("[Datum]")
    expect(fillKnownDates("Ich zahle bis zum [Datum].", null, today)).toContain("[Datum]")
    expect(fillKnownDates("Ich komme am [Datum].", "2027-01-20", today)).toContain("[Datum]")
  })
})
