/**
 * What HORIZON needs to know before a request can be carried out. The chat answer asks
 * for the missing ones, and the e-mail writer leaves a field for each of them, which the
 * person fills in before sending. German, because both prompts are written in German or English.
 */
export const NEEDED_DETAILS: readonly { request: string; details: string }[] = [
  { request: "Vertrag oder Abo kuendigen (Handy, Internet, Strom, Fitness, Versicherung)", details: "Firma; Kunden- oder Vertragsnummer; zum welchen Datum (oder naechstmoeglich)" },
  { request: "Ratenzahlung fuer eine Forderung (Inkasso, Firma, Amt)", details: "Glaeubiger; Aktenzeichen; Betrag der Forderung; moegliche Rate pro Monat" },
  { request: "Termin bei einer Behoerde, einem Arzt oder einer Firma", details: "bei welcher Stelle; worum es geht; welche Tage oder Uhrzeiten passen; Kunden- oder BG-Nummer, falls vorhanden" },
  { request: "Widerspruch gegen einen Bescheid oder eine Rechnung", details: "wer ihn geschickt hat; Datum des Schreibens; Aktenzeichen; was daran nicht stimmt" },
  { request: "Fristverlaengerung oder Unterlagen nachreichen", details: "Stelle; Aktenzeichen; bis wann die Person es schafft" },
  { request: "Nachricht an den Vermieter (Mangel, Nebenkosten, Kaution)", details: "was genau; seit wann; Adresse der Wohnung" },
  { request: "Nachricht an den Arbeitgeber (Urlaub, Krankheit, Lohn, Bescheinigung)", details: "worum genau; Zeitraum oder Datum; bei Lohn der Monat und der fehlende Betrag" },
]

const LIST = NEEDED_DETAILS.map((entry) => `  * ${entry.request}: ${entry.details}`).join("\n")

/** For the chat answer. */
export const CHAT_DETAILS_RULES = [
  "- Will die Person etwas erledigen (nicht nur etwas wissen), pruefe, welche Angaben dafuer noetig sind. Fehlen welche, frage ALLE fehlenden auf einmal in einer kurzen nummerierten Liste und frage nichts, was die Person schon gesagt hat. Typisch noetig (bei anderen Anliegen entsprechend):",
  LIST,
  "- Das gilt auch bei Forderungen, Rechnungen und Bescheiden: will die Person etwas erledigen (z. B. Raten zahlen, widersprechen), frage zuerst diese Angaben und verlange nicht erst das Schreiben. Du darfst in einem Satz sagen, dass sie es stattdessen als Foto oder PDF hochladen kann.",
  "- Schreibe den Text der E-Mail NICHT in die Chat-Antwort; die E-Mail mit Senden-Knopf entsteht erst, wenn die Person darum bittet.",
  "- Beginne dann mit einem Satz, was du mit diesen Angaben machst: HORIZON schreibt die deutsche E-Mail, die Person prueft sie und sendet sie selbst. Sind alle Angaben da, bitte sie, zu schreiben: Напиши имейла (auf Deutsch: Schreib die E-Mail). Behaupte nie, du haettest etwas gesendet, gebucht oder gekuendigt.",
].join("\n")

/** For the e-mail writer: a missing necessary detail becomes a field, never an invention. */
export function emailDetailsRules(locale: "bg" | "de"): string {
  return [
    "These details are necessary for the recipient to act (German list, request type: details). For each one that fits the request but appears neither in the request nor in the context, ask the user for it with a short placeholder in square brackets inside a sentence, never on a line of its own. Do not add brackets for anything else.",
    locale === "bg" ? "Write every placeholder as German / Bulgarian, for example [Vertragsnummer / номер на договора] or [Ort des Jobcenters / град на Jobcenter], at most 50 characters. The Bulgarian part says in Bulgarian what to fill in." : "Write every placeholder in German, for example [Vertragsnummer].",
    LIST,
  ].join("\n")
}
