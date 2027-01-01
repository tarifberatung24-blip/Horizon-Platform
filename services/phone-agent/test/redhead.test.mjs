import { mkdtemp, readFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { lineFindings, redheadCheck, RULES } from "../redhead/check.mjs";
import { callPrompt } from "../prompts.mjs";
import { learn, readLessons } from "../redhead/learned.mjs";
import { reportPrompt } from "../prompts.mjs";
import { ownerReport } from "../redhead/report.mjs";

const job = { client: "Ivan Primerov", callee: "Jobcenter Muster", task: "Frag nach dem Bescheid.", context: "", callLanguage: "de", reportLanguage: "bg" };
const opening = "Guten Tag, ich rufe im Auftrag von Ivan Primerov an. Ich bin Horizon, eine künstliche Intelligenz. Darf ich das Gespräch aufzeichnen?";
const talk = (...agentLines) => [{ who: "agent", text: opening }, { who: "them", text: "Ja, gern." }, ...agentLines.map((text) => ({ who: "agent", text }))];
const report = { summary: "Всичко е наред.", clarified: [], open: [] };
const check = (over = {}) => redheadCheck({ job, transcript: talk(), report, recorded: true, ...over });
const ids = (result) => result.notes.map((note) => note.id);

describe("every corrected mistake stays a permanent test", () => {
  it.each(RULES)("$id is found again and leaves correct sentences alone", (rule) => {
    for (const line of rule.bad) expect(lineFindings(line, { ...job, client: "Ivan" })).toContain(rule.id);
    for (const line of rule.good) expect(lineFindings(line, { ...job, client: "Ivan" })).not.toContain(rule.id);
  });

  it("puts what was learned into the call prompt", () => {
    const prompt = callPrompt(job, { goal: "g", questions: [], constraints: [], facts: [] });
    for (const rule of RULES.filter((r) => r.promptRule)) expect(prompt).toContain(rule.promptRule);
  });
});

describe("the check after a call", () => {
  it("passes a clean call", () => {
    expect(check()).toEqual({ status: "passed", notes: [] });
  });

  it("returns a call that hid that it is an AI, or recorded without asking", () => {
    const bare = [{ who: "agent", text: "Guten Tag, hier ist Horizon." }, { who: "them", text: "Ja?" }];
    expect(ids(check({ transcript: bare }))).toEqual(["no_ai_intro", "recorded_without_consent"]);
    expect(ids(check({ transcript: bare, recorded: false }))).toEqual(["no_ai_intro"]);
  });

  it("returns an invented Vollmacht and keeps a real one", () => {
    const line = "Die Vollmacht haben wir gestern verschickt.";
    expect(check({ transcript: talk(line) }).notes[0]).toMatchObject({ id: "vollmacht_claimed", quote: line });
    expect(check({ transcript: talk(line), job: { ...job, context: "Vollmacht verschickt: am 02.01.2027" } }).status).toBe("passed");
    expect(check({ transcript: talk("Auf welche Adresse soll die Vollmacht geschickt werden?") }).status).toBe("passed");
  });

  it("returns an appointment accepted without the client's choice", () => {
    expect(ids(check({ transcript: talk("Das passt gut.") }))).toEqual(["accepted_appointment"]);
    expect(check({ transcript: talk("Das passt gut."), job: { ...job, confirm: { date: "2027-01-14", time: "10:30" } } }).status).toBe("passed");
  });

  it("returns an amount in the report that nobody said", () => {
    const transcript = [...talk(), { who: "them", text: "Es sind 450 Euro." }];
    expect(check({ transcript, report: { ...report, clarified: ["Сумата е 450 евро."] } }).status).toBe("passed");
    expect(ids(check({ transcript, report: { ...report, summary: "Сумата е 540 евро." } }))).toEqual(["unsaid_number"]);
  });
});

describe("the owner's report", () => {
  it("says what was caught, what has a rule and what is left", () => {
    const returned = (id, bg) => ({ startedAt: "2027-01-02T10:00:00Z", check: { status: "returned", notes: [{ id, bg }] } });
    const text = ownerReport([{ check: { status: "passed", notes: [] } }, returned("promised_bank_data", "Обещал банкови данни"), returned("no_ai_intro", "Не се е представил"), {}]);
    expect(text).toContain("Проверени разговори: 3. Минали: 1. Върнати с бележки: 2. Без проверка (нямало разговор или стари): 1.");
    expect(text.split("## Остава")[1]).toContain("Не се е представил: 1 пъти, последно 2027-01-02");
    expect(text.split("## Остава")[1]).not.toContain("банкови");
  });
});

describe("learning from every check", () => {
  const plan = { goal: "g", questions: [], constraints: [], facts: [] };
  const returned = (...list) => ({ status: "returned", notes: list.map((id) => ({ id, quote: "Иван Примеров, 540 Euro" })) });

  it("reminds the next call of what was caught, counting how often", async () => {
    const folder = await mkdtemp(path.join(tmpdir(), "redhead-"));
    expect(callPrompt(job, plan)).not.toContain("ACHTUNG");
    await learn(folder, returned("vollmacht_claimed", "unsaid_number"));
    await learn(folder, returned("vollmacht_claimed"));
    await learn(folder, { status: "passed", notes: [] });
    const next = { ...job, lessons: await readLessons(folder) };
    expect(callPrompt(next, plan)).toContain("ACHTUNG, das ist schon 2-mal passiert: Behaupte nie, eine Vollmacht");
    expect(reportPrompt(next, plan, [])[0].content).toContain("das ist schon 1-mal passiert: Schreib in den Bericht nur Zahlen");
    // Only the kind of mistake is kept, nothing that was said.
    expect(await readFile(path.join(folder, "lessons.json"), "utf8")).not.toMatch(/Иван|540/);
  });
});
