import type { Locale } from "@/lib/i18n/dictionaries"

/**
 * Copy of the home page below the voice cards (approved by the owner 2027-01-02).
 *
 * Keep the claims true: RED HEAD compares amounts and dates only, so it never promises "no mistakes";
 * the phone agent is not switched on yet, so it always says "soon".
 */
export type HomeScenesCopy = {
  stop: string
  start: string
  redhead: {
    say: string
    line: string
    help: string
    /** The scene in words, for people who cannot see it. */
    scene: string
  }
  chat: { title: string; line: string }
  agent: { soon: string; card: string; listen: string }
  tech: { title: string; marks: string }
}

export const homeScenesCopy: Record<Locale, HomeScenesCopy> = {
  bg: {
    stop: "Спри движението",
    start: "Пусни движението",
    redhead: {
      say: "Един грешен срок може да ти струва скъпо.",
      line: "RED HEAD сверява датите и сумите с писмото, преди да им се довериш.",
      help: "Ако не може да поправи грешката, ти показва какво да провериш.",
      scene: "Под червена каска с лампа излиза катинар и се заключва.",
    },
    chat: {
      title: "Пишеш на български. Имейлът е на немски.",
      line: "Всичко тръгва от един чат.",
    },
    agent: {
      soon: "Скоро",
      card: "Агент, който звъни вместо теб",
      listen: "Чуй разговора",
    },
    tech: { title: "Технологиите зад Horizon", marks: "Логата са марки на техните собственици." },
  },
  de: {
    stop: "Bewegung anhalten",
    start: "Bewegung starten",
    redhead: {
      say: "Eine falsche Frist kann dich viel kosten.",
      line: "RED HEAD gleicht Termine und Beträge mit dem Brief ab, bevor du dich darauf verlässt.",
      help: "Lässt sich der Fehler nicht beheben, siehst du, was du prüfen sollst.",
      scene: "Unter einem roten Helm mit Lampe kommt ein Vorhängeschloss hervor und schließt sich.",
    },
    chat: {
      title: "Du schreibst auf Bulgarisch. Die E-Mail ist auf Deutsch.",
      line: "Alles beginnt in einem Chat.",
    },
    agent: {
      soon: "Bald",
      card: "Ein Agent, der für dich anruft",
      listen: "Anruf anhören",
    },
    tech: { title: "Die Technik hinter Horizon", marks: "Die Logos sind Marken ihrer Inhaber." },
  },
}
