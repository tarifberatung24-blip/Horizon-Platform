import type { Locale } from "@/lib/i18n/dictionaries"

/**
 * The example pictures behind the topics of the home page's chat section (owner, 2027-01-02).
 * Every person, office and amount is invented. Each example shows only what the function does today:
 * jobs open the official search, benefits are an orientation, and the user checks every form.
 */
export type HomeDemo = {
  id: "letters" | "leave" | "jobs" | "cv" | "benefits" | "kindergeld" | "tax"
  topic: string
  icon: "guide" | "jobs" | "benefits" | "kindergeld" | "steuer"
  /** What the user writes; always Bulgarian, as the section says. */
  message: string
  /** Title of the photographed document, when the user sends one. */
  photo?: string
  /** The result: a letter in paragraphs, or rows of label and value. */
  title: string
  titleLang: Locale
  lines?: string[]
  rows?: [label: string, value: string][]
  note: string
  /** RED HEAD checked it: shown with the helmet. */
  checked?: true
}

const leaveLetter = [
  "Sehr geehrte Damen und Herren,",
  "hiermit beantrage ich Urlaub vom 12.01.2027 bis zum 23.01.2027. Bitte bestätigen Sie mir den Urlaub kurz per E-Mail.",
  "Mit freundlichen Grüßen",
]
const cvRows: HomeDemo["rows"] = [
  ["Name", "Ivan Testov"],
  ["Ziel", "Schweißer"],
  ["Erfahrung", "Schweißer, seit 2019"],
  ["Sprachen", "Bulgarisch, Deutsch B1"],
]
const childRows: HomeDemo["rows"] = [
  ["Kind", "Elena Testova"],
  ["Geburtsdatum", "14.03.2026"],
]

export const homeDemoExample: Record<Locale, string> = { bg: "Пример с измислени данни", de: "Beispiel mit erfundenen Daten" }

export const homeDemos: Record<Locale, HomeDemo[]> = {
  bg: [
    {
      id: "letters", topic: "Писма", icon: "guide", message: "Какво пише тук?", photo: "Jobcenter Musterstadt", title: "Обяснение", titleLang: "bg",
      rows: [["От кого", "Jobcenter Musterstadt"], ["Какво искат", "Копие от договора за наем"], ["До кога", "22.01.2027"]],
      note: "Проверено: датата е същата като в писмото.", checked: true,
    },
    { id: "leave", topic: "Отпуск", icon: "guide", message: "Искам отпуск от 12.01.2027 до 23.01.2027", title: "Urlaubsantrag", titleLang: "de", lines: leaveLetter, note: "Проверено: в имейла няма суми и дати, които не си дал.", checked: true },
    {
      id: "jobs", topic: "Работа", icon: "jobs", message: "Търся работа като заварчик в Мюнхен", title: "Търсене на работа", titleLang: "bg",
      rows: [["Професия", "Schweißer"], ["Място", "München"], ["Къде", "Bundesagentur für Arbeit"]],
      note: "Официалната търсачка се отваря попълнена на немски.",
    },
    { id: "cv", topic: "Автобиография", icon: "jobs", message: "Направи ми автобиография", title: "Lebenslauf", titleLang: "de", rows: cvRows, note: "Готова от кратките ти отговори. Ти я преглеждаш." },
    {
      id: "benefits", topic: "Помощи", icon: "benefits", message: "Имам две деца и плащам наем. Какво ми се полага?", title: "Това може да ти се полага", titleLang: "bg",
      rows: [["Kindergeld", "За децата"], ["Kinderzuschlag", "При нисък доход"], ["Wohngeld", "За наема"]],
      note: "Това е ориентация. Решава институцията.",
    },
    { id: "kindergeld", topic: "Kindergeld", icon: "kindergeld", message: "Искам Kindergeld за детето ми", photo: "Geburtsurkunde", title: "Antrag auf Kindergeld", titleLang: "de", rows: childRows, note: "Попълнено от снимката. Ти проверяваш и потвърждаваш." },
    {
      id: "tax", topic: "Данъци", icon: "steuer", message: "Помогни ми с данъците за 2025", photo: "Lohnsteuerbescheinigung", title: "Einkommensteuer 2025", titleLang: "de",
      rows: [["Bruttoarbeitslohn", "32.400,00 €"]],
      note: "Попълнено от снимката. Ти проверяваш и допълваш.",
    },
  ],
  de: [
    {
      id: "letters", topic: "Briefe", icon: "guide", message: "Какво пише тук?", photo: "Jobcenter Musterstadt", title: "Erklärung", titleLang: "de",
      rows: [["Von wem", "Jobcenter Musterstadt"], ["Was sie wollen", "Kopie des Mietvertrags"], ["Bis wann", "22.01.2027"]],
      note: "Geprüft: Das Datum stimmt mit dem Brief überein.", checked: true,
    },
    { id: "leave", topic: "Urlaub", icon: "guide", message: "Искам отпуск от 12.01.2027 до 23.01.2027", title: "Urlaubsantrag", titleLang: "de", lines: leaveLetter, note: "Geprüft: keine Beträge oder Daten, die du nicht genannt hast.", checked: true },
    {
      id: "jobs", topic: "Arbeit", icon: "jobs", message: "Търся работа като заварчик в Мюнхен", title: "Jobsuche", titleLang: "de",
      rows: [["Beruf", "Schweißer"], ["Ort", "München"], ["Wo", "Bundesagentur für Arbeit"]],
      note: "Die offizielle Suche öffnet sich schon ausgefüllt.",
    },
    { id: "cv", topic: "Lebenslauf", icon: "jobs", message: "Направи ми автобиография", title: "Lebenslauf", titleLang: "de", rows: cvRows, note: "Fertig aus deinen kurzen Antworten. Du prüfst ihn." },
    {
      id: "benefits", topic: "Leistungen", icon: "benefits", message: "Имам две деца и плащам наем. Какво ми се полага?", title: "Das kann dir zustehen", titleLang: "de",
      rows: [["Kindergeld", "Für die Kinder"], ["Kinderzuschlag", "Bei wenig Einkommen"], ["Wohngeld", "Für die Miete"]],
      note: "Das ist eine Orientierung. Die Behörde entscheidet.",
    },
    { id: "kindergeld", topic: "Kindergeld", icon: "kindergeld", message: "Искам Kindergeld за детето ми", photo: "Geburtsurkunde", title: "Antrag auf Kindergeld", titleLang: "de", rows: childRows, note: "Aus dem Foto ausgefüllt. Du prüfst und bestätigst." },
    {
      id: "tax", topic: "Steuern", icon: "steuer", message: "Помогни ми с данъците за 2025", photo: "Lohnsteuerbescheinigung", title: "Einkommensteuer 2025", titleLang: "de",
      rows: [["Bruttoarbeitslohn", "32.400,00 €"]],
      note: "Aus dem Foto ausgefüllt. Du prüfst und ergänzt.",
    },
  ],
}
