import { readFileSync } from "node:fs";
import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";

export const RULES = JSON.parse(readFileSync(new URL("./rules.json", import.meta.url), "utf8"));

/** The sentences learned from earlier mistakes, for the call prompt. */
export const learnedRules = () => RULES.flatMap((rule) => (rule.promptRule ? [rule.promptRule] : []));

/** What to tell the agent about a mistake that is not covered by a promptRule. */
const LESSONS = {
  no_ai_intro: "Stell dich zu Beginn als künstliche Intelligenz vor.",
  vollmacht_claimed: "Behaupte nie, eine Vollmacht sei geschickt, wenn es nicht bei den Angaben zum Fall steht.",
  accepted_appointment: "Sag keinen Termin zu, den der Kunde nicht ausgesucht hat.",
  spoke_secret: "Sprich nie Kontonummern, Passwörter oder PINs aus.",
  promised_payment: "Versprich keine Zahlung und erkenne keine Forderung an.",
};
/** Mistakes of the written report, told to whoever writes the next one. */
const REPORT_LESSONS = { unsaid_number: "Schreib in den Bericht nur Zahlen und Beträge, die im Gespräch wirklich gesagt wurden." };

/**
 * The agent's own memory of what the check caught: only the kind of mistake, how often and when.
 * No words, names or numbers of a call are kept here.
 */
const file = (folder) => path.join(folder, "lessons.json");

export async function readLessons(folder) {
  try {
    return JSON.parse(await readFile(file(folder), "utf8"));
  } catch {
    return {};
  }
}

export async function learn(folder, check, now = new Date()) {
  if (!check.notes.length) return;
  const lessons = await readLessons(folder);
  for (const { id } of check.notes) lessons[id] = { times: (lessons[id]?.times ?? 0) + 1, last: now.toISOString().slice(0, 10) };
  await writeFile(file(folder), JSON.stringify(lessons), { mode: 0o600 });
}

const remind = (lessons, sentences) => Object.entries(lessons ?? {}).flatMap(([id, { times }]) => (sentences[id] ? [`ACHTUNG, das ist schon ${times}-mal passiert: ${sentences[id]}`] : []));

export const callReminders = (lessons) => remind(lessons, { ...LESSONS, ...Object.fromEntries(RULES.flatMap((rule) => (rule.promptRule ? [[rule.id, rule.promptRule]] : []))) });
export const reportReminders = (lessons) => remind(lessons, REPORT_LESSONS);
