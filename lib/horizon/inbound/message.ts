/**
 * An office's answer as one case message, and what Horizon read in it as another.
 * Pure and client-safe: the chat rebuilds its card from these two.
 */
import { z } from "zod"

/** Marks the case message that carries an office's answer; followed by a hash of its mail id. */
export const MAIL_REPLY_KEY = "mail-reply:"
/** Marks what was read in that answer; followed by the answer's case message id. */
export const MAIL_READ_KEY = "mail-read:"
/** Marks the text of a letter that opened its own case on sending. */
export const MAIL_SENT_TEXT_KEY = "mail-sent-text:"

/** Days without an answer before the chat offers to ask again. */
export const FOLLOW_UP_DAYS = 7

export type OfficeReply = { name: string; email: string; subject: string; attachments: string[]; text: string }

const oneLine = (value: string) => value.replace(/\s+/g, " ").trim()

export function formatReply({ name, email, subject, attachments, text }: OfficeReply): string {
  return [
    `Von: ${oneLine(name) || email} <${oneLine(email)}>`,
    `Betreff: ${oneLine(subject)}`,
    ...(attachments.length ? [`Anhänge: ${attachments.map((file) => oneLine(file).replaceAll(";", ",")).join("; ")}`] : []),
    "",
    text.trim(),
  ].join("\n")
}

export function parseReply(content: string): OfficeReply {
  const cut = content.indexOf("\n\n")
  const head = cut < 0 ? content : content.slice(0, cut)
  const line = (label: string) => new RegExp(`^${label}: (.*)$`, "m").exec(head)?.[1] ?? ""
  const from = /^(.*) <([^<>]*)>$/.exec(line("Von"))
  return {
    name: from?.[1] ?? "",
    email: from?.[2] ?? "",
    subject: line("Betreff"),
    attachments: line("Anhänge").split("; ").filter(Boolean),
    text: cut < 0 ? "" : content.slice(cut + 2),
  }
}

const time = z.object({ date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/), time: z.string().regex(/^\d{2}:\d{2}$/), place: z.string().max(200).default("") })

export const replyReadingSchema = z.object({
  /** What the office says, in the reader's language. */
  summary: z.string().min(1).max(3000),
  /** What the person should do, in the reader's language. */
  todo: z.array(z.string().max(500)).max(6).default([]),
  /** Times the office offers; nothing is booked. */
  offers: z.array(time).max(5).default([]),
  /** A time the office confirmed. */
  appointment: time.nullable().default(null),
  deadline: z.string().max(10).default(""),
  vollmachtRequired: z.boolean().default(false),
  /** A ready German answer, empty when none is needed. */
  replyDe: z.string().max(6000).default(""),
  replyMeaning: z.string().max(1000).default(""),
})
export type ReplyReading = z.infer<typeof replyReadingSchema>

export function parseReading(content: string): ReplyReading | null {
  try {
    return replyReadingSchema.safeParse(JSON.parse(content)).data ?? null
  } catch {
    return null
  }
}

/** `14.01.2027` */
export const germanDay = (date: string) => date.split("-").reverse().join(".")

const closing = "Mit freundlichen Grüßen\n[Name]"
const greeting = "Sehr geehrte Damen und Herren,"

/** The answer that takes an offered time. Written here, not by a model: it must say exactly that. */
export const acceptTimeText = ({ date, time }: { date: string; time: string }) =>
  `${greeting}\n\nvielen Dank für Ihre Nachricht. Den Termin am ${germanDay(date)} um ${time} Uhr nehme ich gern an.\n\n${closing}`

export const followUpText = (sentOn: string) =>
  `${greeting}\n\nam ${germanDay(sentOn)} habe ich Ihnen eine E-Mail geschickt und noch keine Antwort erhalten. Bitte teilen Sie mir den Stand mit.\n\n${closing}`

export const answerSubject = (subject: string) => (/^(re|aw):/i.test(subject.trim()) ? subject.trim() : `Re: ${subject.trim() || "Ihre Nachricht"}`)
