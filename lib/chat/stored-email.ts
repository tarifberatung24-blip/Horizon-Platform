/**
 * An e-mail written in the chat, as one case message: subject, unsigned German text and its
 * translation. Reopening the conversation rebuilds the card from it. The name is not stored
 * here, because case messages can go back to a model as context.
 */
export type StoredEmail = { subject: string; german: string; bulgarian: string }

export const EMAIL_MESSAGE_KEY = "generate-letter:german:"
/** Marks one e-mail or letter reply as sent; followed by the message or document id. */
export const SENT_MESSAGE_KEY = "letter-sent:"
export const LETTER_MESSAGE_KEY = /^letter:([0-9a-f-]{36}):/i

const TRANSLATION = "\n\n---\nПревод:\n"

export function formatStoredEmail(email: StoredEmail): string {
  return `${email.subject ? `Betreff: ${email.subject}\n\n` : ""}${email.german}${email.bulgarian ? `${TRANSLATION}${email.bulgarian}` : ""}`
}

export function parseStoredEmail(content: string): StoredEmail {
  const at = content.lastIndexOf(TRANSLATION)
  const text = at < 0 ? content : content.slice(0, at)
  const subject = /^Betreff: ([^\n]*)\n\n/.exec(text)
  return {
    subject: subject?.[1] ?? "",
    german: subject ? text.slice(subject[0].length) : text,
    bulgarian: at < 0 ? "" : content.slice(at + TRANSLATION.length),
  }
}
