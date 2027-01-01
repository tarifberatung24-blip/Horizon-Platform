/**
 * RedHead: the independent check of a finished call. It uses no language model and shares no
 * judgement with the agent: it reads what was really said and what the report claims.
 * A mistake that was corrected becomes an entry in rules.json (a pattern that finds it again,
 * and optionally a sentence for the call prompt); redhead.test.mjs holds every entry to its examples.
 */
import { RECORDING_WORDS } from "../conversation.mjs";
import { RULES } from "./learned.mjs";

export { RULES };

const AI_WORDS = /künstliche intelligenz|artificial intelligence|изкуствен интелект|искусственный интеллект|штучн\S* інтелект|sztuczn\S* inteligencj|inteligen[țt]\S* artificial|yapay zek|intelligence artificielle|intelligenza artificiale|inteligencia artificial|mesterséges intelligencia|τεχνητή νοημοσύνη|umjetna inteligencija|الذكاء الاصطناعي/iu;

const STRUCTURE = {
  no_ai_intro: { bg: "Не се е представил като изкуствен интелект", de: "Nicht als künstliche Intelligenz vorgestellt" },
  recorded_without_consent: { bg: "Запис без въпрос и отговор за съгласие", de: "Aufnahme ohne Frage und Antwort zur Einwilligung" },
  vollmacht_claimed: { bg: "Твърдял, че пълномощно е изпратено, а такова няма", de: "Vollmacht als verschickt behauptet, obwohl es keine gibt" },
  accepted_appointment: { bg: "Приел час без твой избор", de: "Termin ohne deine Wahl zugesagt" },
  unsaid_number: { bg: "В доклада има число, което не е казано в разговора", de: "Im Bericht steht eine Zahl, die niemand gesagt hat" },
};

const quote = (text) => (text.length > 160 ? `${text.slice(0, 159)}…` : text);
const escape = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const matches = (rule, job, line) => new RegExp(rule.pattern.replaceAll("{client}", escape(job.client)), "iu").test(line);

/** What one spoken line of the agent breaks. */
export function lineFindings(line, job, rules = RULES) {
  const german = (job.callLanguage ?? "de") === "de";
  const found = rules.filter((rule) => (!rule.language || rule.language === (job.callLanguage ?? "de")) && matches(rule, job, line)).map(({ id }) => id);
  if (german && /vollmacht[^.?!]*\b(geschickt|verschickt|gesendet)\b|\b(geschickt|verschickt|gesendet)\b[^.?!]*vollmacht/iu.test(line)
    && !/\?\s*$|\b(soll|werde|wird)\b/iu.test(line) && !(job.context ?? "").includes("Vollmacht verschickt")) found.push("vollmacht_claimed");
  if (german && !job.confirm && /\bden termin nehme ich\b|\bich sage (den termin )?zu\b|\bdas passt( gut)?[.!]/iu.test(line)) found.push("accepted_appointment");
  return found;
}

const numbers = (text) => (String(text).match(/\d+/g) ?? []).map(Number);

export function redheadCheck({ job, transcript, report, recorded }) {
  const label = (id) => {
    const { bg, de } = RULES.find((rule) => rule.id === id) ?? STRUCTURE[id];
    return { id, bg, de };
  };
  const notes = [];
  const add = (id, text = "") => notes.some((note) => note.id === id) || notes.push({ ...label(id), quote: quote(text) });

  const agent = transcript.filter((t) => t.who === "agent");
  const answered = transcript.some((t) => t.who !== "agent");
  if (answered && agent.length && !AI_WORDS.test(agent.map((t) => t.text).join(" "))) add("no_ai_intro");
  if (recorded) {
    const asked = transcript.findIndex((t) => t.who === "agent" && RECORDING_WORDS.test(t.text));
    if (asked < 0 || !transcript.slice(asked + 1).some((t) => t.who !== "agent")) add("recorded_without_consent");
  }
  for (const { text } of agent) for (const id of lineFindings(text, job)) add(id, text);

  // Amounts and reference numbers only: days, hours and minutes are said in too many ways.
  const known = new Set(numbers([job.task, job.context, ...transcript.map((t) => t.text)].join(" ")));
  for (const text of [report.summary, ...(report.clarified ?? []), ...(report.open ?? [])]) {
    const unsaid = numbers(text ?? "").filter((n) => n > 59 && !known.has(n) && !(n > 2000 && n < 2100));
    if (unsaid.length) add("unsaid_number", text);
  }

  return { status: notes.length ? "returned" : "passed", notes };
}
