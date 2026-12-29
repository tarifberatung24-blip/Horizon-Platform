// Numbers, dates, times and amounts written out the way they are said in German, so no voice has to guess.
const ONES = ["null", "eins", "zwei", "drei", "vier", "fünf", "sechs", "sieben", "acht", "neun", "zehn", "elf", "zwölf", "dreizehn", "vierzehn", "fünfzehn", "sechzehn", "siebzehn", "achtzehn", "neunzehn"];
const TENS = ["", "", "zwanzig", "dreißig", "vierzig", "fünfzig", "sechzig", "siebzig", "achtzig", "neunzig"];
const MONTHS = ["Januar", "Februar", "März", "April", "Mai", "Juni", "Juli", "August", "September", "Oktober", "November", "Dezember"];
const MONTH = MONTHS.join("|");
const DATIVE = /\b(?:am|zum|vom|dem|im|beim|ab|seit|bis|nach|vor)\s+$/i;
const ACCUSATIVE = /\bden\s+$/i;

/** 0 to 999,999,999 as one word, "eins" at the end. */
export function cardinal(n) {
  if (n < 20) return ONES[n];
  if (n < 100) return (n % 10 ? `${stem(n % 10)}und` : "") + TENS[Math.floor(n / 10)];
  if (n < 1000) return `${stem(Math.floor(n / 100))}hundert${n % 100 ? cardinal(n % 100) : ""}`;
  if (n < 1_000_000) return `${stem(Math.floor(n / 1000))}tausend${n % 1000 ? cardinal(n % 1000) : ""}`;
  const millions = Math.floor(n / 1_000_000);
  const rest = n % 1_000_000;
  return `${millions === 1 ? "eine Million" : `${cardinal(millions)} Millionen`}${rest ? ` ${cardinal(rest)}` : ""}`;
}
/** Before another word: "ein", "einundzwanzig", "hundertein". */
const stem = (n) => cardinal(n).replace(/eins$/, "ein");

export function ordinal(n, ending = "te") {
  const special = { 1: "ers", 3: "drit", 7: "sieb", 8: "ach" };
  const last = n % 100;
  const base = last in special ? (n > 100 ? cardinal(n - last) : "") + special[last] : cardinal(n) + (last > 0 && last < 20 ? "" : "s");
  return base + ending;
}

const year = (n) => (n >= 1100 && n < 2000 ? `${cardinal(Math.floor(n / 100))}hundert${n % 100 ? cardinal(n % 100) : ""}` : cardinal(n));
const digits = (text) => [...text].filter((c) => /\d/.test(c)).map((c) => ONES[c]).join(" ");
/** A reference as one says it on the phone: letters and digits one by one, in groups. */
const spell = (text) =>
  text
    .split(/[\s\-–/._]+/)
    .filter(Boolean)
    .map((group) => group.replace(/\d+/g, (d) => ` ${digits(d)} `).replace(/\p{Lu}{2,}/gu, (l) => [...l].join(" ")).trim().replace(/ +/g, " "))
    .join(", ");
const fullYear = (y) => (y.length === 2 ? 2000 + Number(y) : Number(y));
const time = (h, m) => `${stem(Number(h))} Uhr${Number(m) ? ` ${cardinal(Number(m))}` : ""}`;
const whole = (text) => Number(text.replace(/\./g, ""));
/** "14" or "1.284" or "1.284,50" as a number in words. */
const amount = (text) => {
  const [int, part] = text.split(",");
  return part ? `${cardinal(whole(int))} Komma ${digits(part)}` : cardinal(whole(int));
};
const INT = String.raw`\d{1,3}(?:\.\d{3})+|\d{1,9}`;
const CURRENCY = "(?:€|EUR\\b|Euro\\b)";

export function sayGerman(text) {
  const day = (d, before) => ordinal(Number(d), /\d\.,? (?:oder|und)\s+$/.test(before) || DATIVE.test(before) || ACCUSATIVE.test(before) ? "ten" : /\b(?:der|die|das)\s+$/i.test(before) ? "te" : "ter");
  const swap = (pattern, make) => (text = text.replace(pattern, make));

  // References and phone numbers first: nothing inside them is a date or an amount.
  swap(/((?:nummer|zeichen|\bAz\.?|\bNr\.?|\bPLZ|\bPostleitzahl)(?:\s+(?:ist|lautet|war|wäre))?\s*:?\s+)((?=[\p{Lu}\d\-/. ]*\d)[\p{Lu}\d]+(?:[ \-/.]+(?=[\p{Lu}\d]*\d|\p{Lu}\b)[\p{Lu}\d]+)*)/giu, (all, lead, ref) =>
    /\d{3}|[-/]|\p{Lu}\d|\d\p{Lu}/u.test(ref) && ref === ref.toUpperCase() ? lead + spell(ref) : all);
  swap(/\+\d[\d \-/]{5,}\d/g, (n) => `plus ${spell(n.slice(1))}`);
  swap(/(?<![\d.,])0\d{1,5}[ \-/]?\d[\d \-/]{3,}\d/g, spell);
  swap(/(?<![\p{L}\d])\p{Lu}+[-/]\d[\p{Lu}\d\-/]*/gu, spell);
  swap(/(?<![\d.,])\d{3,}(?:[/-][\p{Lu}\d]+)+/gu, spell);

  swap(/(?<![\d.,\-/])(\d{5})(?=\s+\p{Lu}\p{Ll})(?!\s+Euro)/gu, digits);

  swap(/(?<!\d)(\d{1,2})\.\s?(\d{1,2})\.(\d{4}|\d{2})?(?!\d)/g, (all, d, m, y, at, line) =>
    +d >= 1 && +d <= 31 && +m >= 1 && +m <= 12 ? `${day(d, line.slice(0, at))} ${MONTHS[m - 1]}${y ? ` ${year(fullYear(y))}` : line.slice(at + all.length).trim() ? "" : "."}` : all);
  swap(new RegExp(`(?<!\\d)(\\d{1,2})\\.\\s*(${MONTH})(?:\\s+(\\d{4}))?`, "g"), (_, d, m, y, at, line) => `${day(d, line.slice(0, at))} ${m}${y ? ` ${year(Number(y))}` : ""}`);
  swap(new RegExp(`(${MONTH}|\\b(?:Jahr|Jahre|Jahres|seit|geboren))\\s+(1[1-9]\\d\\d|20\\d\\d)(?![\\d.,])`, "g"), (_, w, y) => `${w} ${year(Number(y))}`);

  swap(/(?<![\d.,])(1[1-9]\d\d)(?=\s+geboren)/g, (_, y) => year(Number(y)));

  swap(/(?<![\d.,])([01]?\d|2[0-4])[:.]([0-5]\d)(?:\s*Uhr\b)/g, (_, h, m) => time(h, m));
  swap(/(?<![\d.,:])([01]?\d|2[0-4]):([0-5]\d)(?![\d:])/g, (_, h, m) => time(h, m));
  swap(/(?<![\d.,])([01]?\d|2[0-4])\s*Uhr\b/g, (_, h) => `${stem(Number(h))} Uhr`);

  swap(new RegExp(`(?<![\\d.,])(${INT})(?:,(\\d{2}|-{1,2}|–))?\\s*${CURRENCY}`, "g"), (_, e, c) => `${stem(whole(e))} Euro${Number(c) ? ` ${cardinal(Number(c))}` : ""}`);
  swap(new RegExp(`(?<![\\d.,])(${INT})(,\\d+)?\\s*%`, "g"), (_, i, p) => `${p ? amount(i + p) : stem(whole(i))} Prozent`);
  swap(/§§?\s*/g, (s) => (s.startsWith("§§") ? "Paragrafen " : "Paragraf "));

  // "der 1. Termin": an ordinal only before a word that goes on.
  swap(/(?<![\d.,])(\d{1,3})\.(?=\s+\p{L})/gu, (all, d, at, line) => (/\b(?:der|die|das|dem|den|des|am|im|zum|zur|vom)\s+$/i.test(line.slice(0, at)) ? ordinal(Number(d), /\b(?:der|die|das)\s+$/i.test(line.slice(0, at)) ? "te" : "ten") : all));
  swap(/(?<![\d.,])0\d+(?![\d,])/g, digits);
  swap(/(?<![\d.,])1(?=\s+(Woche|Stunde|Minute|Person|Rate|Seite|Kopie|Unterschrift)\b)/g, "eine");
  swap(/(?<![\d.,])1(?=\s+(Monat|Tag|Jahr|Kind|Brief|Formular|Zimmer)\b)/g, "ein");
  swap(/(?<![\d.,])(\d+)\.(\d{1,2})(?![\d.])/g, (_, a, b) => `${cardinal(Number(a))} Punkt ${digits(b)}`);
  swap(new RegExp(`(?<![\\d.,])(?:${INT})(?:,\\d+)?(?![\\d])`, "g"), amount);
  return text.replace(/\d{10,}/g, digits);
}

const FULL_DATE = `(\\d{1,2})\\.\\s*(${MONTH}|\\d{1,2}\\.)\\s*(20\\d\\d)`;
const dateKey = (d, m, y) => `${+d}.${MONTHS.indexOf(m) + 1 || parseInt(m)}.${y}`;

/** Leaves the year out of a date unless exactly this date is in `known`: the model likes to add the wrong one. */
export function withoutGuessedYear(text, known) {
  const dates = new Set([...known.matchAll(new RegExp(FULL_DATE, "g"))].map(([, d, m, y]) => dateKey(d, m, y)));
  return text.replace(new RegExp(FULL_DATE, "g"), (all, d, m, y) => (dates.has(dateKey(d, m, y)) ? all : `${d}. ${MONTHS[parseInt(m) - 1] ?? m}`));
}
