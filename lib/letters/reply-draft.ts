/**
 * Letter reply draft — recipient suggestion, subject, text and mailto fallback.
 *
 * Pure and client-safe: no provider, no database, no clock. The suggestion is a
 * starting value for an editable field, never an automatic recipient; the send
 * pipeline still requires the user to confirm the address before anything leaves.
 */

import { finishLetter } from "./letter-details"

export type SuggestLetterRecipientInput = {
  sourceText: string
  senderName?: string | null
  ownEmail?: string | null
}

// Same conservative shape as the send pipeline's recipient check: a plausible
// mailbox, with a letter-only TLD so trailing punctuation is not swallowed.
/** Mailboxes nobody answers from, or that are only for data protection questions. */
const NOT_FOR_LETTERS = /^(?:no-?reply|do-?not-?reply|nicht-?antworten|datenschutz|dsb|privacy|newsletter|mailer-daemon|postmaster)(?=[.\-_+@])/i

const EMAIL_PATTERN = /[A-Za-z0-9.!#$%&'*+/=?^_`{|}~-]+@(?:[A-Za-z0-9](?:[A-Za-z0-9-]*[A-Za-z0-9])?\.)+[A-Za-z]{2,}/g

function nameTokens(value: string | null | undefined): string[] {
  return (value ?? "")
    .toLowerCase()
    .split(/[^a-z0-9äöüß]+/i)
    .filter((token) => token.length >= 3)
}

/**
 * Finds the authority's e-mail address in the letter text.
 *
 * The user's own address is ignored, even when it appears first (for example in
 * the letter's addressee block). When the sender name is known, an address whose
 * mailbox or surrounding context matches the sender name wins over an unrelated
 * one; otherwise the first non-own address is returned. Returns null when the
 * letter names no usable address.
 */
export function suggestLetterRecipient(input: SuggestLetterRecipientInput): string | null {
  const text = typeof input.sourceText === "string" ? input.sourceText : ""
  const ownEmail = (input.ownEmail ?? "").trim().toLowerCase()
  const candidates: Array<{ email: string; index: number }> = []
  const seen = new Set<string>()

  for (const match of text.matchAll(EMAIL_PATTERN)) {
    const email = match[0].replace(/[.,;:]+$/, "")
    const key = email.toLowerCase()
    if (NOT_FOR_LETTERS.test(email) || (ownEmail && key === ownEmail)) continue
    if (seen.has(key)) continue
    seen.add(key)
    candidates.push({ email, index: match.index ?? 0 })
  }

  if (candidates.length === 0) return null

  const tokens = nameTokens(input.senderName)
  if (tokens.length > 0) {
    const scored = candidates.map((candidate) => {
      const mailbox = candidate.email.toLowerCase()
      const context = text
        .slice(Math.max(0, candidate.index - 80), candidate.index + candidate.email.length + 80)
        .toLowerCase()
      const mailboxMatches = tokens.filter((token) => mailbox.includes(token)).length
      const contextMatches = tokens.filter((token) => context.includes(token)).length
      const labelled = /(e-?mail|mail|kontakt|antwort|schreiben sie|an:)/i.test(context) ? 1 : 0
      return { ...candidate, score: mailboxMatches * 4 + contextMatches * 2 + labelled }
    })
    scored.sort((a, b) => b.score - a.score || a.index - b.index)
    return scored[0]?.email ?? null
  }

  return candidates[0]?.email ?? null
}

const CYRILLIC = /\p{Script=Cyrillic}/u
const SUBJECT_LINE = /^[ \t]*\**[ \t]*(?:Betreff|Betr\.)[ \t]*:[ \t]*\**[ \t]*(\S.*)$/im

/**
 * Subject for the reply e-mail, always readable for a German recipient: the
 * reply's own "Betreff:" line, else the letter's subject, else a neutral German
 * one. The explanation's subject and sender are written in the reader's language,
 * so a Bulgarian one is never used.
 */
export function replyDraftSubject(input: { subject?: string | null; senderName?: string | null; body?: string | null }): string {
  const line = SUBJECT_LINE.exec(input.body ?? "")?.[1]?.replace(/\*+\s*$/, "").trim() ?? ""
  if (line && !CYRILLIC.test(line)) return line.slice(0, 200)
  const subject = (input.subject ?? "").trim()
  if (subject && !CYRILLIC.test(subject)) return subject
  const sender = (input.senderName ?? "").trim()
  if (sender && !CYRILLIC.test(sender)) return `Antwort: ${sender}`
  return "Antwort auf Ihr Schreiben"
}

const DATE_GAP = "\\[(?:datum|date|дата)[^\\]\\n]{0,30}\\]"
const LETTER_DATE_GAP = new RegExp(`(?:,)?\\s+(?:vom|от)\\s+${DATE_GAP}`, "gi")
const DUE_DATE_GAP = new RegExp(`(bis(?:\\s+spätestens)?(?:\\s+(?:zum|am))?|spätestens(?:\\s+(?:zum|am))?|до|най-късно(?:\\s+(?:до|на))?)\\s+${DATE_GAP}`, "gi")

/**
 * Dates the model left open although nobody has to type them: "Ihr Schreiben vom [Datum]" is
 * dropped, "bis zum [Datum]" gets the deadline the letter names (unless it has passed).
 */
export function fillKnownDates(text: string, deadline: string | null | undefined, today: Date = new Date()): string {
  const withoutLetterDate = text.replace(LETTER_DATE_GAP, "")
  if (!deadline || !/^\d{4}-\d{2}-\d{2}$/.test(deadline) || deadline < today.toISOString().slice(0, 10)) return withoutLetterDate
  const date = deadline.split("-").reverse().join(".")
  return withoutLetterDate.replace(DUE_DATE_GAP, `$1 ${date}`)
}

/** The reply as an e-mail text: no "Betreff:" line (it is the subject), no paper header, signed with the person's name. */
export function replyDraftBody(draft: string, signerName: string | null): string {
  const lines = draft.replace(/\r\n/g, "\n").split("\n")
  const at = lines.findIndex((line) => line.trim())
  const subjectAt = lines.findIndex((line) => SUBJECT_LINE.test(line))
  // Only a heading line above the text; a "Betreff:" further down belongs to the letter.
  if (subjectAt >= 0 && subjectAt - at <= 12) lines.splice(subjectAt, 1)
  return finishLetter(lines.join("\n"), signerName)
}

function encodeMailtoAddress(value: string): string {
  return encodeURIComponent(value).replace(/%40/g, "@")
}

/** A mailto: link with the current recipient, subject and body prefilled. */
export function buildMailtoHref(input: {
  to?: string | null
  subject?: string | null
  body?: string | null
}): string {
  const to = (input.to ?? "").trim().replace(/[\r\n]/g, "")
  const query: string[] = []
  const subject = (input.subject ?? "").trim()
  // Mail apps expect CRLF line breaks in a mailto: body (RFC 6068).
  const body = (input.body ?? "").replace(/\r?\n/g, "\r\n")
  if (subject) query.push(`subject=${encodeURIComponent(subject)}`)
  if (body) query.push(`body=${encodeURIComponent(body)}`)
  return `mailto:${encodeMailtoAddress(to)}${query.length > 0 ? `?${query.join("&")}` : ""}`
}

/** Windows cuts or refuses longer mailto: links; phones take them. */
const DESKTOP_MAILTO_MAX = 1_900

/** The mailto: link for the person's own mail app; a text too long for a desktop is left out (it is on the clipboard). */
export function buildOwnMailHref(input: { to: string; subject: string; body: string }, phone: boolean): string {
  const full = buildMailtoHref(input)
  return phone || full.length <= DESKTOP_MAILTO_MAX ? full : buildMailtoHref({ ...input, body: "" })
}

/** Gmail's own compose window in the browser, prefilled. Needs no connected account and no Google approval. */
export function buildGmailComposeHref(input: { to: string; subject: string; body: string }): string {
  const query = new URLSearchParams({ view: "cm", fs: "1", to: input.to.trim(), su: input.subject.trim() })
  const base = `https://mail.google.com/mail/?${query}`
  const full = `${base}&${new URLSearchParams({ body: input.body })}`
  return full.length <= 7_000 ? full : base
}
