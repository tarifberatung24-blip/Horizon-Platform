import { expect, it } from "vitest";
import { createTts } from "../backends.mjs";
import { sayGerman } from "../german.mjs";

it.each([
  ["am Donnerstag, den 14. Januar 2027, um 10:30 Uhr in Zimmer 214", "am Donnerstag, den vierzehnten Januar zweitausendsiebenundzwanzig, um zehn Uhr dreißig in Zimmer zweihundertvierzehn"],
  ["Bis zum 8. Januar. Der 1. Termin. Heute ist der 21. Dezember.", "Bis zum achten Januar. Der erste Termin. Heute ist der einundzwanzigste Dezember."],
  ["geboren am 03.05.1984, 08:00 bis 17 Uhr", "geboren am dritten Mai neunzehnhundertvierundachtzig, acht Uhr bis siebzehn Uhr"],
  ["am 5.1. oder 6.1.", "am fünften Januar oder sechsten Januar."],
  ["1.284,50 Euro, 75 € im Monat, 1 Euro, 19 %", "eintausendzweihundertvierundachtzig Euro fünfzig, fünfundsiebzig Euro im Monat, ein Euro, neunzehn Prozent"],
  ["Das Aktenzeichen ist 4471/2026.", "Das Aktenzeichen ist vier vier sieben eins, zwei null zwei sechs."],
  ["Das Aktenzeichen ist JC-88213-B, die Kundennummer 90417733.", "Das Aktenzeichen ist J C, acht acht zwei eins drei, B, die Kundennummer neun null vier eins sieben sieben drei drei."],
  ["unter 0621 4837 29 oder +49 176 5550123", "unter null sechs zwei eins, vier acht drei sieben, zwei neun oder plus vier neun, eins sieben sechs, fünf fünf fünf null eins zwei drei"],
  ["Hauptstraße 12, 68159 Mannheim, § 16 SGB II", "Hauptstraße zwölf, sechs acht eins fünf neun Mannheim, Paragraf sechzehn SGB II"],
  ["Also 12. Danke. 1 Woche, 2,5 Stunden.", "Also zwölf. Danke. eine Woche, zwei Komma fünf Stunden."],
  ["Die Aktenzeichen und Unterlagen sind da.", "Die Aktenzeichen und Unterlagen sind da."],
])("says %s in German", (written, spoken) => expect(sayGerman(written)).toBe(spoken));

it("tells the zonos voice the language, and writes German numbers out", async () => {
  const sent = [];
  const real = globalThis.fetch;
  globalThis.fetch = async (_url, { body }) => (sent.push(JSON.parse(body)), new Response(new Uint8Array(8)));
  try {
    for (const lang of ["de", "en", "bg"]) await createTts({ kind: "zonos", url: "http://voice", voice: "v", lang })("Zimmer 214");
  } finally {
    globalThis.fetch = real;
  }
  expect(sent.map(({ language, text }) => [language, text])).toEqual([["de", "Zimmer zweihundertvierzehn"], ["en_us", "Zimmer 214"], ["bg", "Zimmer 214"]]);
  expect(() => createTts({ kind: "zonos", url: "http://voice", voice: "v" })).toThrow(/language/);
});
