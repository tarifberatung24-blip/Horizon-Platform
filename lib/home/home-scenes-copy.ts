import type { Locale } from "@/lib/i18n/dictionaries"

/**
 * Copy of the home page below the voice cards (approved by the owner 2027-01-02).
 *
 * Keep the claims true: RED HEAD compares values with the letter and can miss a swapped one, so it never promises "no mistakes";
 * the phone agent is not switched on yet, so it always says "soon".
 */
export type HomeScenesCopy = {
  redhead: {
    say: string
    line: string
    /** What RED HEAD does today, all of it, in short (lib/letters/redhead.ts). */
    checks: string[]
    /** The scene in words, for people who cannot see it. */
    scene: string
  }
  chat: { title: string; line: string }
  agent: { soon: string; card: string; listen: string }
  tech: { title: string; marks: string }
}

export const homeScenesCopy: Record<Locale, HomeScenesCopy> = {
  bg: {
    redhead: {
      say: "Един грешен срок може да ти струва скъпо.",
      line: "RED HEAD сверява датите и сумите с писмото, преди да им се довериш.",
      checks: ["Проверява дати, суми, IBAN, номера, подател и срок.", "Показва ти къде пише в писмото.", "При грешка иска ново обяснение.", "Спира имейла, докато не поправиш или потвърдиш съмнителното."],
      scene: "От червена каска с лампа излиза катинар, застава върху нея и се заключва.",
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
    redhead: {
      say: "Eine falsche Frist kann dich viel kosten.",
      line: "RED HEAD gleicht Termine und Beträge mit dem Brief ab, bevor du dich darauf verlässt.",
      checks: ["Prüft Termine, Beträge, IBAN, Nummern, Absender und Frist.", "Zeigt dir die Stelle im Brief.", "Verlangt bei einem Fehler eine neue Erklärung.", "Hält die E-Mail an, bis du Zweifelhaftes korrigierst oder bestätigst."],
      scene: "Aus einem roten Helm mit Lampe kommt ein Vorhängeschloss, stellt sich darauf und schließt sich.",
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
