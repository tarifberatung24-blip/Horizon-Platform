/**
 * Outgoing letter — pure helpers shared by the send form and `/api/letters/send`.
 *
 * Client-safe: no provider, no database. The send route re-checks everything
 * here on the server; the form only uses it to explain why "send" is disabled.
 */

export const OUTGOING_MAX_BODY = 8_000
export const OUTGOING_MAX_SUBJECT = 200
/** Gmail's message limit is 25 MB including base64 overhead; stay well below. */
export const OUTGOING_MAX_ATTACHMENT_BYTES = 10 * 1024 * 1024

/** Square-bracket placeholders the letter generator leaves for unknown data: `[Name]`, `[Your Address]`. */
const PLACEHOLDER_PATTERN = /\[[^\][\n]{1,60}\]/g

/** The placeholders still present in the text, de-duplicated and in order. */
export function remainingPlaceholders(text: string): string[] {
  return [...new Set(text.match(PLACEHOLDER_PATTERN) ?? [])]
}

/** One header line: no line breaks (header injection), collapsed spaces, bounded length. */
export function sanitizeSubject(value: string): string {
  return value.replace(/[\r\n\u0000-\u001f]+/g, " ").replace(/\s{2,}/g, " ").trim().slice(0, OUTGOING_MAX_SUBJECT)
}

/**
 * The subject the model proposes for its own letter, or "" when it is not usable as it is
 * (gap, Cyrillic, too long); the form then falls back to `defaultSubject`.
 */
export function proposedSubject(value: unknown): string {
  if (typeof value !== "string") return ""
  const subject = sanitizeSubject(value)
    .replace(/^(?:betreff|subject)\s*:\s*/i, "")
    .replace(/^["„“”']+|["„“”'.]+$/g, "")
    .trim()
  return subject.length > 100 || /[[\]]|\p{Script=Cyrillic}/u.test(subject) ? "" : subject
}

/** A file name safe inside a MIME header: ASCII letters, digits, dot, dash, underscore. */
export function safeAttachmentName(name: string, fallback: string): string {
  const cleaned = name
    .normalize("NFKD")
    .replace(/[^\w.\- ]+/g, "")
    .replace(/\s+/g, "_")
    .replace(/^\.+/, "")
    .slice(0, 80)
  return cleaned || fallback
}

const SUBJECTS: Record<string, string> = {
  Finanzamt: "Anfrage an das Finanzamt",
  Jobcenter: "Anfrage an das Jobcenter",
  Familienkasse: "Anfrage an die Familienkasse",
  "Health Insurance": "Anfrage an die Krankenkasse",
  Other: "Mein Anliegen",
}

/** A starting subject by recipient type; the user can edit it. */
export function defaultSubject(recipientType: string): string {
  return SUBJECTS[recipientType] ?? SUBJECTS.Other
}

export type OutgoingSendCode =
  | "AUTHENTICATION_REQUIRED"
  | "RATE_LIMITED"
  | "SEND_REQUEST_INVALID"
  | "RECIPIENT_MISSING"
  | "RECIPIENT_MALFORMED"
  | "RECIPIENT_NOT_CONFIRMED"
  | "CONTENT_NOT_CONFIRMED"
  | "PLACEHOLDERS_REMAIN"
  | "FILE_TYPE_NOT_ALLOWED"
  | "FILE_TOO_LARGE"
  | "FILE_EMPTY"
  | "FILE_INVALID_SIGNATURE"
  | "FILE_NAME_INVALID"
  | "CUSTOMER_GMAIL_UNAVAILABLE"
  | "EMAIL_SEND_FAILED"
