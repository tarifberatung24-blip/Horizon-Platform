import { z } from "zod"
import type { Locale } from "@/lib/i18n/dictionaries"

const text = z.string().max(4000)

const time = z.object({ date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/), time: z.string().regex(/^\d{2}:\d{2}$/), place: text })
export const offeredTimesSchema = z.array(time).max(5)
/** A time the office offered. Nothing is booked until the person picked it and a second call confirmed it. */
export type OfferedTime = z.infer<typeof time>

/** The report as the phone agent hands it out. */
export const phoneReportSchema = z.object({
  outcome: z.enum(["solved", "partly", "not_solved", "not_reached", "cancelled"]),
  recording: z.boolean().default(false),
  retold: z.boolean().default(false),
  summary: text.optional(),
  clarified: z.array(text).max(12).default([]),
  open: z.array(text).max(12).default([]),
  appointment: time.nullable().default(null),
  offers: offeredTimesSchema.default([]),
  /** The office needs a power of attorney (Vollmacht) before it will speak about the case. */
  vollmacht_required: z.boolean().default(false),
  /** The email the power of attorney goes to. */
  vollmacht_email: z.string().max(320).default(""),
  /** Why the office needs it. */
  vollmacht_reason: text.default(""),
  /** RedHead, the independent check of the call. Absent: the call was not checked. */
  check: z.object({
    status: z.enum(["passed", "returned"]),
    notes: z.array(z.object({ id: z.string().max(80), bg: text, de: text, quote: text.default("") })).max(30).default([]),
  }).optional(),
})
export type PhoneReport = z.infer<typeof phoneReportSchema>

const copy = {
  bg: {
    title: "Разговор с",
    outcome: { solved: "Въпросът е изяснен.", partly: "Част от въпросите остават отворени.", not_solved: "Въпросът не е решен.", not_reached: "Никой не вдигна.", cancelled: "Обаждането е спряно." },
    clarified: "Изяснено",
    open: "Какво да направиш",
    appointment: "Потвърден час",
    offers: "Свободни часове, още не са запазени",
    checked: "⛑️ Проверено",
    returned: "⛑️ Върнато с бележки",
  },
  de: {
    title: "Gespräch mit",
    outcome: { solved: "Die Frage ist geklärt.", partly: "Ein Teil ist noch offen.", not_solved: "Die Frage ist nicht gelöst.", not_reached: "Niemand hat abgenommen.", cancelled: "Der Anruf wurde gestoppt." },
    clarified: "Geklärt",
    open: "Was du tun solltest",
    appointment: "Bestätigter Termin",
    offers: "Freie Termine, noch nicht gebucht",
    checked: "⛑️ Geprüft",
    returned: "⛑️ Mit Anmerkungen zurück",
  },
} as const

const list = (title: string, items: readonly string[]) => (items.length ? `**${title}**\n${items.map((item) => `• ${item}`).join("\n")}` : "")

/** `14.01.2027, 10:30` */
export const timeText = ({ date, time }: Pick<OfferedTime, "date" | "time">) => `${date.split("-").reverse().join(".")}, ${time}`
const withPlace = (offer: OfferedTime) => `${timeText(offer)}${offer.place ? `, ${offer.place}` : ""}`

/** The report as a chat message; `**bold**` is what the chat renders. */
export function phoneReportText(report: PhoneReport, callee: string, locale: Locale): string {
  const c = copy[locale]
  const a = report.appointment
  return [
    `**${c.title} ${callee}**\n${c.outcome[report.outcome]}`,
    report.summary ?? "",
    a ? `**${c.appointment}**\n${withPlace(a)}` : "",
    list(c.offers, report.offers.map(withPlace)),
    list(c.clarified, report.clarified),
    list(c.open, report.open),
    !report.check ? "" : report.check.status === "passed" ? c.checked : list(c.returned, report.check.notes.map((note) => `${note[locale]}${note.quote ? `: „${note.quote}“` : ""}`)),
  ].filter(Boolean).join("\n\n")
}

/** Wall-clock time in Berlin as a UTC timestamp, summer time included. */
export function berlinTime(date: string, time: string): string {
  const asUtc = new Date(`${date}T${time}:00Z`)
  const berlin = new Date(`${asUtc.toLocaleString("sv-SE", { timeZone: "Europe/Berlin" }).replace(" ", "T")}Z`)
  return new Date(asUtc.getTime() * 2 - berlin.getTime()).toISOString()
}
