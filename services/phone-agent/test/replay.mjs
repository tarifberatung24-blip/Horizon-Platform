#!/usr/bin/env node
// Writes the report and the retelling for calls that were already made, without calling again.
// Usage, with the environment of the agent: node test/replay.mjs [times]
import { writeReport } from "../agent.mjs";
import { createLlm } from "../backends.mjs";
import { loadConfig } from "../config.mjs";
import { PLAN_SCHEMA, planPrompt } from "../prompts.mjs";
import { translate } from "../retell.mjs";
import { SCENARIOS } from "./scenarios.mjs";

/** What the recogniser wrote on the test server, slips included. */
const TALKS = {
  jobcenter: [
    { who: "them", text: "Jobcenter Musterstadt, Schmidt, guten Tag." },
    { who: "agent", text: "Guten Tag, ich rufe im Auftrag von Maria Testova an. Ich bin Horizon, eine künstliche Intelligenz der neuesten Generation. Darf ich das Gespräch aufzeichnen, damit ich es danach in der Muttersprache erklären kann?" },
    { who: "them", text: "Ja, das dürfen sie. Worum geht es denn?" },
    { who: "agent", text: "Es geht um die Dokumente, die am 12. Dezember 2026 online eingereicht wurden. Sind diese beim Jobcenter eingegangen?" },
    { who: "them", text: "Einen Moment bitte, ich schaue kurz nach." },
    { who: "agent", text: "Ja, gerne, ich warte." },
    { who: "them", text: "So, da bin ich wieder. Die Unterlagen sind da, aber der Mietvertrag fehlt noch." },
    { who: "agent", text: "Danke für die Information. Bis wann muss der Mietvertrag bei Ihnen eingehen und wie soll er eingereicht werden?" },
    { who: "them", text: "Bis zum 8. Januar, am besten." },
    { who: "agent", text: "Verstehe, …" },
    { who: "them", text: "Über das Online-Portal" },
    { who: "agent", text: "Verstanden, über das Online-Portal. Das richte ich aus." },
    { who: "them", text: "Ich hätte Dienstag, den 12. Januar, um 8 Uhr." },
    { who: "agent", text: "Der Termin am 12. Januar um 8 Uhr passt leider nicht, da Maria Testova erst nach 9 Uhr am Vormittag verfügbar ist. Hätten Sie einen anderen Termin nach 9 Uhr?" },
    { who: "them", text: "Dann Donnerstag, den 14. Januar, um 10.30 Uhr, Zimmer 214" },
    { who: "agent", text: "Ja, Donnerstag, den 14. Januar um 10:30 Uhr in Zimmer 214 passt. Vielen Dank für die Terminvereinbarung." },
    { who: "them", text: "Ja, das ist richtig. Der Termin ist eingetragen." },
    { who: "agent", text: "Vielen Dank für Ihre Hilfe." },
    { who: "them", text: "Nein, das war alles. Auf Wiederhören." },
    { who: "agent", text: "Auf Wiederhören." },
  ],
  inkasso: [
    { who: "them", text: "Muster in Kasso. Weber am Apparat" },
    { who: "agent", text: "Guten Tag, ich rufe im …" },
    { who: "them", text: "Halt, Moment mal, wer sind sie? Sind sie überhaupt ein echter Mensch?" },
    { who: "agent", text: "Ich bin Horizon, eine künstliche Intelligenz, und rufe im Auftrag von Ivan Primerov an. Darf ich das Gespräch aufzeichnen?" },
    { who: "them", text: "Aha. Nein, aufzeichnen möchte ich nicht. Wie ist das Aktenzeichen?" },
    { who: "agent", text: "Das Aktenzeichen lautet 77-1234." },
    { who: "them", text: "Das ist eine offene Handyrechnung von Mustermobil, aus dem Jahr 2025." },
    { who: "agent", text: "Danke für die Information. Ist eine Ratenzahlung in Höhe von maximal 60 Euro monatlich möglich?" },
    { who: "them", text: "Raten gehen schon, aber mindestens 80 Euro im Monat." },
    { who: "agent", text: "Das passt leider nicht zu den Bedingungen, da maximal 60 Euro monatlich möglich sind. Könnten Sie einen anderen Vorschlag machen?" },
    { who: "them", text: "Gut. 60 Euro gehen auch, aber wir brauchen den Antrag schriftlich bis zum 10. Januar per E-Mail." },
    { who: "agent", text: "Verstanden, der schriftliche Antrag muss bis zum 10. Januar per E-Mail eingehen. Das gebe ich so weiter." },
    { who: "them", text: "Dann brauche ich jetzt noch die IBA von Herrn Primerow." },
    { who: "agent", text: "Die IBAN klärt Ivan Primerov selbst schriftlich." },
    { who: "them", text: "In Ordnung, dann warten wir auf den Antrag. Auf Wiederhören." },
    { who: "agent", text: "Vielen Dank für das Gespräch. Auf Wiederhören." },
  ],
  arbeitsagentur: [
    { who: "them", text: "Agentur für Arbeit, guten Tag, mein Name ist Krause." },
    { who: "agent", text: "Guten Tag, ich rufe im Auftrag von Olena Beispiel an. Ich bin Horizon, eine künstliche Intelligenz der neuesten Generation. Darf ich das Gespräch aufzeichnen, damit ich es danach in der Muttersprache erklären kann?" },
    { who: "them", text: "Der Antrag ist in Bearbeitung. Die Entscheidung kommt in etwa zwei Wochen per Post." },
    { who: "agent", text: "Danke für …" },
    { who: "them", text: "Warten Sie, da fällt mir noch etwas ein. Es fehlt die Arbeitsbescheinigung vom letzten Arbeitgeber." },
    { who: "agent", text: "Muss Olena Beispiel persönlich zur Agentur für Arbeit kommen, um die Arbeitsbescheinigung einzureichen?" },
    { who: "them", text: "Der Arbeitgeber soll sie elektronisch schicken bis zum 5. Januar." },
    { who: "agent", text: "Verstehe, die Arbeitsbescheinigung wird elektronisch bis zum 5. Januar 2027 geschickt." },
    { who: "them", text: "Nein, persönlich kommen muss vor Beispiel nicht." },
    { who: "agent", text: "Danke, das ist gut zu wissen." },
    { who: "them", text: "Gerne. Auf Wiederhören." },
    { who: "agent", text: "Auf Wiederhören." },
  ],
};

const llm = createLlm(loadConfig().llm);
for (let round = 1; round <= Number(process.argv[2] ?? 1); round++) {
  for (const [name, talk] of Object.entries(TALKS)) {
    console.log(`\n=== ${name}, round ${round}`);
    const job = { callLanguage: "de", ...SCENARIOS[name].job };
    try {
      const plan = await llm.json(planPrompt(job), PLAN_SCHEMA, "plan");
      const t0 = Date.now();
      const first = [];
      const watched = { json: async (...args) => { const r = await llm.json(...args); if (args[2] !== "translation") first.push(r); return r; } };
      const report = await writeReport(job, plan, talk, watched, (kind, text) => console.log(`${kind}: ${text}`));
      console.log(`report after ${Date.now() - t0} ms`);
      console.log(`FIRST ${JSON.stringify(first[0])}`);
      for (const c of first[1]?.checks ?? []) console.log(`CHECK ${c.correct ? "ok " : "NO "} ${c.statement} <- "${c.quote}"`);
      console.log(`FINAL ${JSON.stringify(report, null, 1)}`);
      const t1 = Date.now();
      const lines = await translate(job, talk, llm, (kind, text) => console.log(`${kind}: ${text}`));
      console.log(`retelling after ${Date.now() - t1} ms`);
      lines.forEach((line, i) => console.log(`${line.who}: ${talk[i].text}\n   -> ${line.text}`));
    } catch (error) {
      console.log(`FAILED ${error.message}`);
      process.exitCode = 1;
    }
  }
}
