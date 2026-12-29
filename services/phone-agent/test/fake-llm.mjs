// A scripted stand-in for the language model: tests the phone, hearing, speaking and turn taking alone.
// It proves nothing about how well the real model understands.
import http from "node:http";

const REPORT = { outcome: "solved", summary: "Тест", clarified: [], open: [], appointment: null, offers: [] };
const REPLIES = [
  [/worum geht/i, "Danke. Ich möchte wissen, ob die Unterlagen vom 12. Dezember angekommen sind. Und was fehlt noch?"],
  [/mietvertrag/i, "Verstanden, der Mietvertrag fehlt. Bis wann und wie kann Frau Testova ihn einreichen?"],
  [/portal/i, "Danke, bis zum 8. Januar über das Portal. Könnte Frau Testova auch einen Termin bekommen, vormittags nach 9 Uhr?"],
  [/12\. januar|8 uhr/i, "Das ist leider zu früh, Frau Testova kann erst nach 9 Uhr. Haben Sie einen anderen Vormittag?"],
  [/18\. januar/i, "Danke, das gebe ich so weiter. Können Sie die Termine kurz freihalten?"],
  [/214/i, "Das gebe ich so weiter. Donnerstag, der 14. Januar, um 10 Uhr 30. Welche Termine hätten Sie noch?"],
  [/freihalten/i, "Vielen Dank. Gibt es noch etwas, das ich wissen muss?"],
  [/wer sind sie|mensch/i, "Nein, ich bin ein digitaler Assistent. Ich rufe für Herrn Primerov an. Darf ich das Gespräch aufzeichnen?"],
  [/aktenzeichen/i, "Gut, ich nehme nichts auf. Das Aktenzeichen ist 77 1234. Wofür ist diese Forderung?"],
  [/handy/i, "Danke. Kann Herr Primerov in Raten zahlen, höchstens 60 Euro im Monat?"],
  [/80 euro/i, "Mehr als 60 Euro kann er nicht zahlen. Ist das trotzdem möglich?"],
  [/iban/i, "Die IBAN gebe ich am Telefon nicht weiter. Herr Primerov schickt den Antrag schriftlich."],
  [/antrag schriftlich/i, "Verstanden, schriftlich bis zum 10. Januar per E-Mail."],
  [/aufnehmen ist/i, "Vielen Dank. Wann wird über den Antrag von Frau Beispiel vom 1. Dezember entschieden?"],
  [/zwei wochen/i, "Danke, das ist gut zu wissen. Dann habe ich noch eine zweite Frage, und zwar geht es darum, ob Frau Beispiel persönlich zu Ihnen kommen muss oder nicht."],
  [/arbeitsbescheinigung/i, "Gut, dass Sie es sagen. Bis wann muss die Arbeitsbescheinigung da sein?"],
  [/5\. januar/i, "Verstanden, bis zum 5. Januar. Muss Frau Beispiel persönlich kommen?"],
  [/persönlich/i, "Alles klar, vielen Dank für Ihre Hilfe."],
  [/wiederh/i, "Vielen Dank, auf Wiederhören. [ENDE]"],
];

const server = http.createServer(async (req, res) => {
  let raw = "";
  for await (const chunk of req) raw += chunk;
  const body = JSON.parse(raw);
  const last = body.messages.at(-1).content;
  const schema = body.response_format?.json_schema?.name;
  if (schema) {
    const refused = /möchte ich nicht/i.test(last);
    const allowed = /dürfen sie|aufnehmen ist in ordnung/i.test(last);
    const value = {
      plan: { goal: "Test", questions: [], constraints: [], facts: [] },
      consent: { recording: refused ? "no" : allowed ? "yes" : "unclear" },
      report: REPORT,
      review: { checks: [], report: REPORT },
    }[schema];
    res.end(JSON.stringify({ choices: [{ message: { content: JSON.stringify(value) } }] }));
    return;
  }
  const text = REPLIES.find(([pattern]) => pattern.test(last))?.[1] ?? "Können Sie das bitte noch einmal sagen?";
  res.writeHead(200, { "content-type": "text/event-stream" });
  for (const word of text.split(/(?<= )/)) {
    res.write(`data: ${JSON.stringify({ choices: [{ delta: { content: word } }] })}\n\n`);
    await new Promise((r) => setTimeout(r, 15));
  }
  res.end("data: [DONE]\n\n");
});
server.listen(Number(process.env.PORT ?? 8110), "127.0.0.1");
