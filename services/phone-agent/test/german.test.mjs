import { expect, it } from "vitest";
import { createTts } from "../backends.mjs";
import { sayGerman, withoutGuessedYear } from "../german.mjs";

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
  globalThis.fetch = async (_url, { body }) => (sent.push(JSON.parse(body)), new Response(loud(500)));
  try {
    for (const lang of ["de", "en", "bg"]) await createTts({ kind: "zonos", url: "http://voice", voice: "v", lang })("Zimmer 214");
  } finally {
    globalThis.fetch = real;
  }
  expect(sent.map(({ language, text }) => [language, text])).toEqual([["de", "Zimmer zweihundertvierzehn"], ["en_us", "Zimmer 214"], ["bg", "Zimmer 214"]]);
  expect(() => createTts({ kind: "zonos", url: "http://voice", voice: "v" })).toThrow(/language/);
});

/** What the voice server sends: 32 bit samples, 44,100 a second. */
function loud(ms) {
  return new Uint8Array(Float32Array.from({ length: Math.round(44.1 * ms) }, (_, i) => 0.3 * Math.sin(i / 20)).buffer);
}

it("makes a short sentence again when the voice babbles after it, and never lets it run on", async () => {
  const real = globalThis.fetch;
  const voice = createTts({ kind: "zonos", url: "http://voice", voice: "v", lang: "de" });
  const seconds = async (...lengths) => {
    let asked = 0;
    globalThis.fetch = async () => new Response(loud(lengths[Math.min(asked++, lengths.length - 1)]));
    return [Math.round((await voice("Auf Wiederhören.")).length / 1600) / 10, asked];
  };
  try {
    expect(await seconds(1100)).toEqual([1.1, 1]);
    expect(await seconds(8000, 1100)).toEqual([1.1, 2]);
    expect(await seconds(8000)).toEqual([1.8, 3]);
  } finally {
    globalThis.fetch = real;
  }
});

it("says a year only when this very date is known with it", () => {
  const known = "Eingereicht am 12.12.2026. Der Bescheid ist vom 3. März 2025.";
  expect(withoutGuessedYear("Also bis zum 8. Januar 2026 online.", known)).toBe("Also bis zum 8. Januar online.");
  expect(withoutGuessedYear("Also bis zum 08.01.2026 online.", known)).toBe("Also bis zum 08. Januar online.");
  expect(withoutGuessedYear("Am 12. Dezember 2026 und am 3. März 2025.", known)).toBe("Am 12. Dezember 2026 und am 3. März 2025.");
});
