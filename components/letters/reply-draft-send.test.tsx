import { renderToStaticMarkup } from "react-dom/server"
import { describe, expect, it, vi } from "vitest"

vi.mock("next/navigation", () => ({
  usePathname: () => "/bg/dashboard",
  useSearchParams: () => new URLSearchParams(),
}))

import { LanguageProvider } from "@/lib/i18n/language-context"
import { getDictionary } from "@/lib/i18n/dictionaries"
import { ReplyDraftSend } from "./reply-draft-send"

const bg = getDictionary("bg")
const de = getDictionary("de")

const explanation = {
  senderType: "jobcenter" as const,
  senderName: "Jobcenter Saarlouis",
  subject: "Mitwirkung",
  meaning: "Искат документи.",
  deadline: null,
  deadlineEvidence: "",
  urgency: "medium" as const,
  consequences: "",
  legalBasis: "",
  options: [],
  nextSteps: ["Изпратете документите"],
  replyDraftDe: "Sehr geehrte Damen und Herren,\n\nanbei die Unterlagen.",
  confidence: 0.9,
}

const render = (props: Partial<React.ComponentProps<typeof ReplyDraftSend>> = {}, locale: "bg" | "de" = "bg") =>
  renderToStaticMarkup(
    <LanguageProvider initialLocale={locale}>
      <ReplyDraftSend explanation={explanation} {...props} />
    </LanguageProvider>,
  )

describe("ReplyDraftSend", () => {
  it("shows the Horizon origin line inside the editable reply text", () => {
    const html = render({ suggestedRecipient: "leistungen@jobcenter.de" })
    expect(html).toContain("Gesendet über die Plattform HORIZON")
    expect(html).toMatch(/<textarea[^>]*>[^<]*Gesendet über die Plattform HORIZON/)
  })

  it("prefills the suggested recipient in an editable input", () => {
    const html = render({ suggestedRecipient: "leistungen@jobcenter.de" })
    expect(html).toContain(bg.letterExplainer.reply.recipientLabel)
    expect(html).toMatch(/<input[^>]*type="email"[^>]*value="leistungen@jobcenter\.de"/)
  })

  it("leads with the own mail app, prefilled, when Gmail is not connected", () => {
    const html = render({ suggestedRecipient: "leistungen@jobcenter.de", gmailConnected: false })
    expect(html).toContain(bg.letterExplainer.reply.connectGmail)
    expect(html).toContain('href="/bg/konto/integrationen/email"')
    expect(html).toContain(bg.ownMail.open)
    expect(html).toContain("https://mail.google.com/mail/?view=cm")
    expect(html).toMatch(/mailto:leistungen@jobcenter\.de\?subject=Mitwirkung&amp;body=Sehr%20geehrte/)
    expect(html).not.toContain(bg.outgoingLetter.send)
  })

  it("sends through Horizon with one button when Gmail is connected", () => {
    const html = render({ suggestedRecipient: "leistungen@jobcenter.de", gmailConnected: true })
    expect(html).not.toContain(bg.letterExplainer.reply.connectGmail)
    expect(html).not.toContain(bg.ownMail.open)
    expect(html).toContain(bg.outgoingLetter.send)
    expect(html).not.toContain("mailto:")
  })

  it("offers a field per open placeholder and blocks sending until they are filled", () => {
    const html = render({
      suggestedRecipient: "leistungen@jobcenter.de",
      explanation: { ...explanation, replyDraftDe: "Sehr geehrte Damen und Herren,\n[Vertragsnummer]" },
    })
    expect(html).toContain(bg.letterExplainer.reply.fillIn)
    expect(html).toContain('<span lang="de">Vertragsnummer</span>')
    expect(html).toContain('disabled=""')
    expect(html).not.toContain("mailto:")
    expect(render({ suggestedRecipient: "leistungen@jobcenter.de" })).not.toContain('disabled=""')
  })

  it("signs with the profile name and moves the Betreff line into the subject", () => {
    const html = render({ signerName: "Ivan Petrov", gmailConnected: true, explanation: { ...explanation, replyDraftDe: "Betreff: Unterlagen\n\nSehr geehrte Damen und Herren,\n\nanbei.\n\nMit freundlichen Grüßen\nIhr Name" } })
    expect(html).toContain("Ivan Petrov")
    expect(html).not.toContain("Ihr Name")
    expect(html).not.toContain("Betreff:")
    expect(html).toMatch(/value="Unterlagen"/)
  })

  it("shows what the German text says in the reader's language, when known", () => {
    expect(render({ explanation: { ...explanation, replyMeaning: "Изпращате документите." } })).toContain("Изпращате документите.")
    expect(render()).not.toContain(bg.letterExplainer.reply.meaning)
  })

  it("speaks German on the German page", () => {
    const html = render({ suggestedRecipient: "leistungen@jobcenter.de" }, "de")
    expect(html).toContain(de.letterExplainer.reply.connectGmail)
    expect(html).toContain(de.ownMail.open)
    expect(html).not.toContain(bg.letterExplainer.reply.connectGmail)
  })
})

describe("ReplyDraftSend without an address in the letter", () => {
  it("offers the official finder of the office, and no address", () => {
    const html = render()
    expect(html).toContain('href="https://www.arbeitsagentur.de/ueber-uns/ansprechpartner"')
    expect(html).toContain(bg.letterExplainer.reply.recipientFind)
  })
})
