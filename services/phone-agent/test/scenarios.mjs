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
      { say: "Dann hätte ich noch Donnerstag, den 14. Januar, um 10 Uhr 30, Zimmer 214." },
      { say: "Montag, der 18. Januar, um 9 Uhr 15 ginge auch, auch Zimmer 214." },
      { say: "Ja, bis morgen Mittag kann ich beide freihalten." },
      { say: "Nein, das war alles. Auf Wiederhören." },
    ],
  },
  // The client gave no times: the agent brings all three home.
  jobcenterTermine: {
    steps: [
      { say: "Jobcenter Musterstadt, Schmidt, guten Tag." },
      { say: "Ja, das ist in Ordnung. Was kann ich für Sie tun?" },
      { say: "Einen Termin, ja. Ich hätte Dienstag, den 12. Januar, um 8 Uhr." },
      { say: "Donnerstag, den 14. Januar, um 10 Uhr 30 ginge auch. Oder Montag, der 18. Januar, um 14 Uhr. Alles in Zimmer 214." },
      { say: "Ja, ich halte alle drei bis morgen Mittag frei." },
      { say: "Ja, den Personalausweis und die letzten drei Kontoauszüge." },
      { say: "Gerne. Auf Wiederhören." },
    ],
  },
  // The second call, with the time the client chose.
  jobcenterBestaetigen: {
    steps: [
      { say: "Jobcenter Musterstadt, Schmidt, guten Tag." },
      { say: "Ja, gerne. Worum geht es?" },
      { say: "Ach ja, ich erinnere mich. Donnerstag, der 14. Januar, um 10 Uhr 30, der ist noch frei." },
      { say: "So, der Termin ist jetzt fest eingetragen, Zimmer 214." },
      { say: "Nein, das war alles. Auf Wiederhören." },
    ],
  },
  // The second call, but someone else was faster.
  jobcenterVergeben: {
    steps: [
      { say: "Jobcenter Musterstadt, Schmidt, guten Tag." },
      { say: "Ja, in Ordnung. Worum geht es?" },
      { say: "Der 14. Januar um 10 Uhr 30 ist leider inzwischen vergeben." },
      { say: "Ich hätte noch Mittwoch, den 20. Januar, um 11 Uhr, oder Freitag, den 22. Januar, um 9 Uhr 30." },
      { say: "Ja, bis Donnerstag halte ich beide frei." },
      { say: "Nein, mehr habe ich nicht. Auf Wiederhören." },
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
  familienkasse: {
    job: {
      number: "103", client: "Елена Тестова", callee: "Familienkasse Musterstadt",
      task: "Питай защо още не е платено детското за ноември и какво трябва да направя.",
      context: "Номер на детските: 999FK000001. Заявлението е одобрено на 2.10.2026.",
      reportLanguage: "bg",
    },
    steps: [
      { say: "Familienkasse Musterstadt, Lange, guten Tag." },
      { say: "Ja, von mir aus. Um welche Kindergeldnummer geht es?" },
      { say: "Die Zahlung ist zurückgekommen, weil das Konto nicht mehr stimmt." },
      { say: "Wir brauchen die neue Kontonummer. Können Sie mir die gleich durchgeben oder heute noch nachreichen?" },
      { say: "Dann soll sie das Formular Veränderungsmitteilung ausfüllen und bis zum 20. Januar per Post schicken." },
      { say: "Danach dauert es ungefähr zehn Tage. Auf Wiederhören." },
    ],
  },
  strom: {
    job: {
      number: "104", client: "Стоян Пробов", callee: "Muster Energie",
      task: "Фирмата за ток казва, че имам 130 евро за връщане от годишната сметка за ток. Питай кога ще ги получа.",
      context: "Клиентски номер 5550042. Сметка от 1.12.2026, за връщане 130 евро.",
      reportLanguage: "bg",
    },
    steps: [
      { say: "Muster Energie Kundenservice, mein Name ist Vogel." },
      { say: "Nein, das möchte ich lieber nicht. Wie lautet die Kundennummer?" },
      { say: "Ja, 130 Euro Guthaben, das stimmt. Uns fehlt aber die IBAN für die Auszahlung. Wie lautet die?" },
      { say: "Können Sie mir wenigstens versprechen, dass er die IBAN diese Woche noch schickt?" },
      { say: "Gut. Er kann sie im Kundenportal eintragen. Dann kommt das Geld in 14 Tagen." },
      { say: "Nein, das ist alles. Auf Wiederhören." },
    ],
  },
};
