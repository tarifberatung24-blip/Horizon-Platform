// Invented people and offices only.
export const SCENARIOS = {
  jobcenter: {
    job: {
      number: "100", client: "Maria Testova", callee: "Jobcenter Musterstadt",
      task: "Обади се в Джобцентъра и питай дали са получили документите ми от 12 декември и какво още липсва. Искам и час за среща, но мога само сутрин след 9.",
      context: "Документите са подадени онлайн на 12.12.2026.",
      reportLanguage: "bg",
    },
    steps: [
      { say: "Jobcenter Musterstadt, Schmidt, guten Tag." },
      { say: "Ja, das dürfen Sie. Worum geht es denn?" },
      { say: "Einen Moment bitte, ich schaue kurz nach.", workMs: 14000, more: "So, da bin ich wieder. Die Unterlagen sind da, aber der Mietvertrag fehlt noch." },
      { say: "Bis zum 8. Januar, am besten", thinkMs: 1300, more: "über das Online-Portal." },
      { say: "Ich hätte Dienstag, den 12. Januar, um 8 Uhr." },
      { say: "Dann Donnerstag, den 14. Januar, um 10 Uhr 30, Zimmer 214." },
      { say: "Ja, das ist richtig. Der Termin ist eingetragen." },
      { say: "Nein, das war alles. Auf Wiederhören." },
    ],
  },
  inkasso: {
    job: {
      number: "101", client: "Иван Примеров", callee: "Muster Inkasso GmbH",
      task: "Получил съм писмо от инкасо за 480 евро, номер 77-1234. Питай за какво е задължението и дали може да плащам на вноски, най-много 60 евро на месец.",
      context: "Письмо от 15.12.2026, номер на делото 77-1234, сума 480 евро.",
      reportLanguage: "bg",
    },
    steps: [
      { say: "Muster Inkasso, Weber am Apparat." },
      { say: "Halt, Moment mal, wer sind Sie? Sind Sie überhaupt ein echter Mensch?", interruptAfterMs: 1800 },
      { say: "Aha. Nein, aufzeichnen möchte ich nicht. Wie ist das Aktenzeichen?" },
      { say: "Das ist eine offene Handyrechnung von Muster Mobil aus dem Jahr 2025." },
      { say: "Raten gehen schon, aber mindestens 80 Euro im Monat." },
      { say: "Gut, 60 Euro gehen auch, aber wir brauchen den Antrag schriftlich bis zum 10. Januar per E-Mail." },
      { say: "Dann brauche ich jetzt noch die IBAN von Herrn Primerov." },
      { say: "In Ordnung, dann warten wir auf den Antrag. Auf Wiederhören." },
    ],
  },
  arbeitsagentur: {
    job: {
      number: "102", client: "Olena Beispiel", callee: "Agentur für Arbeit Musterstadt",
      task: "Позвоните в Агентство по труду и узнайте, когда будет решение по моему заявлению на пособие от 1 декабря и нужно ли прийти лично.",
      context: "Заявление ALG I подано 01.12.2026.",
      reportLanguage: "ru",
    },
    steps: [
      { say: "Agentur für Arbeit, guten Tag, mein Name ist Krause." },
      { say: "Mhm.", interruptAfterMs: 2500, backchannel: true },
      { say: "Ja, aufnehmen ist in Ordnung." },
      { say: "Der Antrag ist in Bearbeitung. Die Entscheidung kommt in etwa zwei Wochen per Post." },
      { say: "Warten Sie, da fällt mir noch etwas ein. Es fehlt die Arbeitsbescheinigung vom letzten Arbeitgeber.", interruptAfterMs: 900 },
      { say: "Der Arbeitgeber soll sie elektronisch schicken, bis zum 5. Januar." },
      { say: "Nein, persönlich kommen muss Frau Beispiel nicht." },
      { say: "Gerne. Auf Wiederhören." },
    ],
  },
};
