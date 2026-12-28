import { z } from "zod"
import type { Locale } from "@/lib/i18n/dictionaries"

const text = z.string().max(4000)

/** The report as the phone agent hands it out. */
export const phoneReportSchema = z.object({
  outcome: z.enum(["solved", "partly", "not_solved", "not_reached", "cancelled"]),
  recording: z.boolean().default(false),
  retold: z.boolean().default(false),
  summary: text.optional(),
  clarified: z.array(text).max(12).default([]),
  open: z.array(text).max(12).default([]),
  appointment: z.object({ date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/), time: z.string().regex(/^\d{2}:\d{2}$/), place: text }).nullable().default(null),
})
export type PhoneReport = z.infer<typeof phoneReportSchema>

const copy = {
  bg: {
    title: "Разговор с",
    outcome: { solved: "Въпросът е изяснен.", partly: "Част от въпросите остават отворени.", not_solved: "Въпросът не е решен.", not_reached: "Никой не вдигна.", cancelled: "Обаждането е спряно." },
    clarified: "Изяснено",
    open: "Какво да направиш",
    appointment: "Час",
  },
  de: {
    title: "Gespräch mit",
    outcome: { solved: "Die Frage ist geklärt.", partly: "Ein Teil ist noch offen.", not_solved: "Die Frage ist nicht gelöst.", not_reached: "Niemand hat abgenommen.", cancelled: "Der Anruf wurde gestoppt." },
    clarified: "Geklärt",
    open: "Was du tun solltest",
    appointment: "Termin",
  },
} as const

const list = (title: string, items: readonly string[]) => (items.length ? `**${title}**\n${items.map((item) => `• ${item}`).join("\n")}` : "")

/** The report as a chat message; `**bold**` is what the chat renders. */
export function phoneReportText(report: PhoneReport, callee: string, locale: Locale): string {
  const c = copy[locale]
  const a = report.appointment
  const date = a?.date.split("-").reverse().join(".")
  return [
    `**${c.title} ${callee}**\n${c.outcome[report.outcome]}`,
    report.summary ?? "",
    a ? `**${c.appointment}**\n${date}, ${a.time}${a.place ? `, ${a.place}` : ""}` : "",
    list(c.clarified, report.clarified),
    list(c.open, report.open),
  ].filter(Boolean).join("\n\n")
}

/** Wall-clock time in Berlin as a UTC timestamp, summer time included. */
export function berlinTime(date: string, time: string): string {
  const asUtc = new Date(`${date}T${time}:00Z`)
  const berlin = new Date(`${asUtc.toLocaleString("sv-SE", { timeZone: "Europe/Berlin" }).replace(" ", "T")}Z`)
  return new Date(asUtc.getTime() * 2 - berlin.getTime()).toISOString()
}
