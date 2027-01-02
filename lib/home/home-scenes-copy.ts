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
    letter: string
    explanation: string
    wrong: string
    fixed: string
  }
  chat: { title: string; line: string; message: string; messageLang: "bg"; checked: string; topics: string[] }
  agent: { soon: string; title: string; roles: { who: string; does: string }[]; card: string; cardLine: string; listen: string }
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
      scene: "В писмото пише 22.01.2027, в обяснението 29.01.2027. Червена каска с лампа хваща грешката и датата става 22.01.2027.",
      letter: "Писмото",
      explanation: "Обяснението",
      wrong: "Грешка",
      fixed: "Поправено",
    },
    chat: {
      title: "Пишеш на български. Имейлът е на немски.",
      line: "Всичко тръгва от един чат.",
      message: "Искам отпуск от 12.01.2027 до 23.01.2027",
      messageLang: "bg",
      checked: "Проверено: в имейла няма суми и дати, които не си дал.",
      topics: ["Писма", "Отпуск", "Работа", "Автобиография", "Помощи", "Kindergeld", "Данъци"],
    },
    agent: {
      soon: "Скоро",
      title: "Агент, който звъни вместо теб",
      roles: [
        { who: "Ти", does: "Казваш задачата на български." },
        { who: "Агентът", does: "Говори с институцията на немски." },
        { who: "Horizon", does: "Показва ти какво са отговорили." },
      ],
      card: "Агент, който звъни вместо теб",
      cardLine: "Скоро: говори с институцията на немски.",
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
      scene: "Im Brief steht 22.01.2027, in der Erklärung 29.01.2027. Ein roter Helm mit Lampe findet den Fehler, und das Datum wird zu 22.01.2027.",
      letter: "Der Brief",
      explanation: "Die Erklärung",
      wrong: "Fehler",
      fixed: "Korrigiert",
    },
    chat: {
      title: "Du schreibst auf Bulgarisch. Die E-Mail ist auf Deutsch.",
      line: "Alles beginnt in einem Chat.",
      message: "Искам отпуск от 12.01.2027 до 23.01.2027",
      messageLang: "bg",
      checked: "Geprüft: keine Beträge oder Daten, die du nicht genannt hast.",
      topics: ["Briefe", "Urlaub", "Arbeit", "Lebenslauf", "Leistungen", "Kindergeld", "Steuern"],
    },
    agent: {
      soon: "Bald",
      title: "Ein Agent, der für dich anruft",
      roles: [
        { who: "Du", does: "Nennst die Aufgabe auf Bulgarisch." },
        { who: "Der Agent", does: "Spricht mit der Behörde auf Deutsch." },
        { who: "Horizon", does: "Zeigt dir, was sie geantwortet hat." },
      ],
      card: "Ein Agent, der für dich anruft",
      cardLine: "Bald: spricht mit der Behörde auf Deutsch.",
      listen: "Anruf anhören",
    },
    tech: { title: "Die Technik hinter Horizon", marks: "Die Logos sind Marken ihrer Inhaber." },
  },
}
