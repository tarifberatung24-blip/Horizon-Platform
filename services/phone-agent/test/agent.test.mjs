import assert from "node:assert/strict";
import { test, vi } from "vitest";

import { appointmentDate, checkJob, cutShort, offeredTimes, unsaidNumbers, vollmachtFields, writeReport } from "../agent.mjs";
import { FRAME_BYTES, RATE, dtmf, parseWav, pcmToWav, resampler, rms, toFrames, trimSilenceLive, wavTo8k } from "../audio.mjs";
import { Conversation, sentenceEnd, toMessages } from "../conversation.mjs";
import { createLlm } from "../backends.mjs";
import { forCall } from "../languages.mjs";
import { callPrompt, planPrompt } from "../prompts.mjs";
import { translate } from "../retell.mjs";
import { SpeechDetector, cleanTranscript, endsWithGoodbye, heardPart, isBackchannel, isHoldRequest, patienceMs, saysGoodbye, speaksAsDebtor } from "../turns.mjs";

const tone = (ms, level = 4000) => {
  const pcm = Buffer.alloc((RATE * ms) / 1000 * 2);
  for (let i = 0; i < pcm.length / 2; i++) pcm.writeInt16LE(Math.round(level * Math.sin(i / 3)), i * 2);
  return pcm;
};
const quiet = (ms) => Buffer.alloc((RATE * ms) / 1000 * 2);
const tick = () => new Promise((r) => setTimeout(r, 0));
const job = { number: "100", client: "Maria Testova", callee: "Amt", task: "x", callLanguage: "de", reportLanguage: "bg" };
const plan = { goal: "g", questions: [], constraints: [], facts: [] };

function conversation({ heard = [], reply = "Gut, danke für die Auskunft.", consent = "unclear", tts, stream } = {}) {
  const talk = new Conversation({
    job,
    plan,
    stt: async () => heard.shift() ?? "",
    tts: tts ?? (async () => tone(1000)),
    llm: { stream: stream ?? async function* () { yield reply; }, json: async () => ({ recording: consent }) },
  });
  /** Plays sound to the agent frame by frame and returns how many frames the agent spoke. */
  const play = async (pcm) => {
    let spoken = 0;
    for (const frame of toFrames(pcm)) {
      if (talk.nextFrame()) spoken++;
      talk.hear(frame);
      await tick();
    }
    return spoken;
  };
  return { talk, play };
}

test("only allowed numbers can be called", () => {
  assert.throws(() => checkJob(job, []), /not allowed/);
  assert.throws(() => checkJob({ ...job, number: "100\nChannel: x" }, ["100\nChannel: x"]), /not a phone number/);
  assert.throws(() => checkJob({ ...job, callLanguage: "xx" }, ["100"]), /unknown language/);
  assert.equal(checkJob(job, ["100"]).callLanguage, "de");
});

test("an appointment gets the next possible year", () => {
  const now = new Date("2026-12-28T12:00:00Z");
  const at = (day, month) => appointmentDate({ day, month, hour: 9, minute: 5, place: "" }, now);
  assert.deepEqual(at(14, 1), { date: "2027-01-14", time: "09:05", place: "" });
  assert.equal(at(28, 12).date, "2026-12-28");
  assert.equal(at(31, 2), null);
  assert.equal(appointmentDate(null), null);
});

test("offered times come once each, the earliest first, without impossible dates", () => {
  const offer = (day, month, hour) => ({ day, month, hour, minute: 0, place: "214" });
  const times = offeredTimes([offer(18, 1, 14), offer(12, 1, 8), offer(31, 2, 9), offer(12, 1, 8)], new Date("2026-12-28T12:00:00Z"));
  assert.deepEqual(times.map(({ date, time }) => `${date} ${time}`), ["2027-01-12 08:00", "2027-01-18 14:00"]);
});

test("only the time the client chose may be agreed to", () => {
  const confirm = { date: "2027-01-14", time: "10:30", place: "Zimmer 214" };
  assert.match(callPrompt(job, plan), /noch keinen Termin ausgesucht/);
  const second = checkJob({ ...job, confirm }, ["100"]);
  assert.match(callPrompt(second, plan), /Donnerstag, 14\. Januar 2027, 10:30 Uhr, Zimmer 214 ausgesucht\. Nur diesen einen Termin/);
  assert.match(planPrompt(second)[1].content, /10:30 Uhr/);
  for (const wrong of [null, "", {}, { ...confirm, date: "2027-13-14" }, { ...confirm, time: "um 10" }, { ...confirm, place: 5 }]) assert.throws(() => checkJob({ ...job, confirm: wrong }, ["100"]), /confirm/);
});

test("sound: WAV round trip, resampling and phone keys", () => {
  const pcm = tone(100);
  assert.deepEqual(parseWav(pcmToWav(pcm)).pcm, pcm);
  assert.equal(wavTo8k(pcmToWav(Buffer.alloc(16000 * 2), 16000)).length, RATE * 2);
  assert.ok(rms(dtmf("1").subarray(0, FRAME_BYTES)) > 1000);
  assert.equal(dtmf("x").length, 0);
});

test("sound that arrives in pieces comes out the same as in one piece", async () => {
  const input = Float32Array.from({ length: 44100 }, (_, i) => 5000 * Math.sin(i / 30));
  const all = resampler(44100);
  const whole = Buffer.concat([all(input), all()]);
  const bits = resampler(44100);
  const parts = [];
  for (let i = 0; i < input.length; i += 777) parts.push(bits(input.subarray(i, i + 777)));
  parts.push(bits());
  assert.equal(whole.length, RATE * 2);
  assert.deepEqual(Buffer.concat(parts), whole);
  const pieces = async function* () { yield* [quiet(300), tone(100), quiet(200), tone(100), quiet(500)]; };
  let length = 0;
  for await (const piece of trimSilenceLive(pieces())) length += piece.length;
  assert.equal(length, quiet(40 + 100 + 200 + 100 + 40).length);
});

test("a streaming voice starts before the sentence is finished, and a late piece is silence, not the end", async () => {
  let more;
  const tts = Object.assign(async () => tone(1000), {
    bufferMs: 100,
    stream: async function* () {
      yield tone(200);
      await new Promise((r) => (more = r));
      yield tone(200);
    },
  });
  const { talk, play } = conversation({ tts });
  talk.say("Guten Tag zusammen.");
  await tick();
  assert.equal(await play(quiet(300)), 15); // 10 frames of speech, then silence while waiting
  assert.equal(talk.transcript.length, 0);
  more();
  await tick();
  await play(quiet(500));
  assert.deepEqual(talk.transcript.map((t) => t.text), ["Guten Tag zusammen."]);
  assert.equal(talk.talking, false);
});

test("a click is not speech, a word is", () => {
  const d = new SpeechDetector();
  const feed = (pcm) => toFrames(pcm).map((f) => d.push(f));
  assert.ok(!feed(Buffer.concat([quiet(400), tone(40), quiet(400)])).includes("start"));
  assert.ok(feed(tone(300)).includes("start"));
});

test("half sentences get more patience than whole ones", () => {
  assert.ok(patienceMs("Bis zum 8. Januar, und") > 2000);
  assert.ok(patienceMs("Die Nummer ist 0 6 8") > patienceMs("Das ist richtig."));
  assert.equal(patienceMs("Um 10 Uhr 30."), 600);
});

test("listening noises, waiting and recogniser noise", () => {
  for (const t of ["Mhm.", "Mm-hmm.", "Ja, okay.", "Да, добре", "tak"]) assert.ok(isBackchannel(t), t);
  assert.ok(!isBackchannel("Ja, aber wer sind Sie?"));
  assert.ok(isBackchannel("Till I'm", 300));
  assert.ok(!isBackchannel("Nein!", 300));
  assert.ok(isHoldRequest("Einen Moment bitte, ich schaue kurz nach."));
  assert.ok(!isHoldRequest("Moment, wer sind Sie?"));
  assert.equal(cleanTranscript("[Musik] ♪♪"), "");
  assert.equal(heardPart("eins zwei drei vier", 0.5), "eins zwei …");
});

test("dates and abbreviations do not cut a sentence", () => {
  assert.equal(sentenceEnd("Der Termin ist am 14. Januar in Zimmer 2"), -1);
  assert.equal(sentenceEnd("Das passt mir gut. Und"), "Das passt mir gut. ".length);
});

test("stops when interrupted and answers what was said", async () => {
  const { talk, play } = conversation({ heard: ["Amt, guten Tag.", "Worum geht es denn?", "Welcher Antrag denn?"] });
  await play(Buffer.concat([tone(600), quiet(5000), tone(700), quiet(1000)]));
  assert.ok(talk.talking);
  await play(tone(700));
  assert.ok(!talk.talking, "silent while the other side talks");
  await play(quiet(2400));
  assert.equal(talk.metrics.interruptions, 1);
  assert.match(talk.transcript[3].text, /…$/);
  assert.equal(talk.transcript[4].text, "Welcher Antrag denn?");
  assert.equal(talk.transcript[5].text, "Gut, danke für die Auskunft.");
});

test("goes on talking after a listening noise", async () => {
  const { talk, play } = conversation({ heard: ["Amt, guten Tag.", "Mhm."] });
  await play(Buffer.concat([tone(600), quiet(1000), tone(300), quiet(800)]));
  assert.ok(talk.talking);
  await play(quiet(1200));
  await play(quiet(3000));
  assert.match(talk.transcript[1].text, /mithören\?$/);
});

test("a pause inside a sentence is heard as one sentence", async () => {
  const { talk, play } = conversation({ heard: ["Amt.", "Bis zum 8. Januar, und", "Bis zum 8. Januar, und zwar online."] });
  await play(Buffer.concat([tone(600), quiet(2400)]));
  await play(Buffer.concat([tone(600), quiet(1500), tone(600), quiet(900)]));
  assert.equal(talk.transcript.filter((t) => t.who === "them").at(-1).text, "Bis zum 8. Januar, und zwar online.");
});

test("records only after a yes, and a later no deletes it", async () => {
  const refused = conversation({ heard: ["Amt.", "Nein, bitte nicht."], consent: "no" });
  await refused.play(Buffer.concat([tone(600), quiet(5000), tone(600), quiet(2400)]));
  assert.equal(refused.talk.recording(), null);

  const allowed = conversation({ heard: ["Amt.", "Ja, gerne doch."], consent: "yes" });
  assert.deepEqual(allowed.talk.live(), { allowed: null });
  assert.equal(allowed.talk.recording(), null);
  await allowed.play(Buffer.concat([tone(600), quiet(5000), tone(600), quiet(2400)]));
  assert.ok(allowed.talk.recording().length > 0);
  // The client who listens gets the same sound, from where they were, and nothing after a "no".
  assert.deepEqual(refused.talk.live(), { allowed: false });
  const first = allowed.talk.live();
  assert.equal(first.pcm.length, 50 * FRAME_BYTES);
  assert.equal(allowed.talk.live(first.next).pcm.length, 0);
  assert.equal(allowed.talk.live(first.next - 3).pcm.length, 3 * FRAME_BYTES);
  assert.equal(allowed.talk.live(first.next + 9).next, first.next);
  allowed.talk.llm.json = async () => ({ recording: "no" });
  allowed.talk.checkConsent("Bitte doch keine Aufnahme.");
  await allowed.talk.consentCheck;
  assert.equal(allowed.talk.recording(), null);
  assert.deepEqual(allowed.talk.live(first.next), { allowed: false });
});

test("no question and no recording before the introduction was heard to the end", async () => {
  const asked = [];
  const { talk, play } = conversation({
    heard: ["Amt.", "Ja, aufnehmen ist in Ordnung.", "Ja, gerne."],
    consent: "yes",
    stream: async function* () { asked.push(1); yield "Wann wird entschieden?"; },
  });
  // The other side cuts into the first sentence and says yes to a question that was not asked yet.
  await play(Buffer.concat([tone(600), quiet(900), tone(700), quiet(900)]));
  await talk.consentCheck;
  assert.equal(talk.consent, "unknown");
  await play(quiet(3600));
  assert.equal(asked.length, 0);
  assert.equal(talk.recording(), null);
  const said = talk.transcript.at(-1).text;
  for (const part of [/im Auftrag von Maria Testova an\./, /künstliche Intelligenz der neuesten Generation\./, /aufzeichnen.*darf Maria Testova mithören\?$/]) assert.match(said, part);
  // Now it was asked, so this yes counts.
  await play(Buffer.concat([tone(600), quiet(1000)]));
  await talk.consentCheck;
  assert.equal(talk.consent, "yes");
  assert.equal(asked.length, 1);
});

test("a yes before the question is not shown to the consent check", async () => {
  const shown = [];
  const { talk, play } = conversation({ heard: ["Amt.", "Ja, aufnehmen ist in Ordnung.", "Worum geht es?"] });
  talk.llm.json = async (messages) => { shown.push(messages.at(-1).content); return { recording: "unclear" }; };
  await play(Buffer.concat([tone(600), quiet(900), tone(700), quiet(5000), tone(600), quiet(1000)]));
  await talk.consentCheck;
  assert.equal(shown.length, 1);
  assert.doesNotMatch(shown[0], /in Ordnung/);
  assert.match(shown[0], /Worum geht es/);
});

test("hangs up after its goodbye even without the end mark", async () => {
  const { talk, play } = conversation({ heard: ["Amt.", "Nein, das war alles."], reply: "Vielen Dank. Auf Wiederhören." });
  await play(Buffer.concat([tone(600), quiet(5000), tone(700), quiet(8500)]));
  assert.equal(await Promise.race([talk.done, "still on the line"]), "completed");
  assert.ok(!talk.transcript.some((t) => /sind Sie noch da/.test(t.text)));
});

test("hangs up once the other side has said goodbye, unless something is still open", async () => {
  const sound = () => Buffer.concat([tone(600), quiet(5000), tone(700), quiet(6000)]);
  const bye = conversation({ heard: ["Amt.", "Dann war es das. Auf Wiederhören."], reply: "Danke für das Gespräch." });
  await bye.play(sound());
  assert.equal(await Promise.race([bye.talk.done, "still on the line"]), "completed");
  const open = conversation({ heard: ["Amt.", "Auf Wiederhören."], reply: "Einen Moment bitte, bis wann ist die Frist?" });
  await open.play(sound());
  assert.equal(await Promise.race([open.talk.done, "still on the line"]), "still on the line");
  for (const heard of ["Danach dauert es zehn Tage, auf jeder höheren.", "Nein, das ist alles. Verfeder hören."]) assert.ok(saysGoodbye(heard));
  assert.ok(!saysGoodbye("Können Sie das wieder hören, wenn ich lauter spreche?"));
});

test("a sentence that breaks off is asked for again, never spoken in half", async () => {
  const answers = [["Verstanden, danke. ", "Der Antrag muss bis", " zum"], ["Der Antrag muss bis zum 10. Januar da sein."]];
  const asked = [];
  const { talk, play } = conversation({ heard: ["Amt.", "Bis zum 10. Januar."], stream: async function* (messages) { asked.push(messages); yield* answers.shift(); } });
  await play(Buffer.concat([tone(600), quiet(5000), tone(700), quiet(5000)]));
  assert.match(talk.transcript.at(-1).text, /Verstanden, danke\. Der Antrag muss bis zum 10\. Januar da sein\.$/);
  assert.equal(asked.length, 2);
  assert.equal(asked[1].at(-2).content, "Verstanden, danke.");
});

test("an empty or broken first sentence is asked for again instead of giving up", async () => {
  const answers = [["Ne"], [], ["Nein, ich bin eine künstliche Intelligenz."]];
  const asked = [];
  const { talk, play } = conversation({ heard: ["Amt.", "Sind Sie ein Mensch?"], stream: async function* (messages) { asked.push(messages); yield* answers.shift(); } });
  await play(Buffer.concat([tone(600), quiet(5000), tone(700), quiet(4000)]));
  assert.equal(talk.transcript.at(-1).text, "Nein, ich bin eine künstliche Intelligenz.");
  assert.equal(asked.length, 3);
});

test("the model never sees its own sentence cut off, only how far it was heard", () => {
  const messages = toMessages([
    { who: "them", text: "Amt." },
    { who: "agent", text: "Ich bin Horizon, eine …", whole: "Ich bin Horizon, eine künstliche Intelligenz.", heard: "Ich bin Horizon, eine …" },
    { who: "them", text: "Wer sind Sie?" },
  ]);
  assert.equal(messages[1].content, "Ich bin Horizon, eine künstliche Intelligenz.");
  assert.match(messages[2].content, /nur zu hören: "Ich bin Horizon, eine …"\. Antworte zuerst .+\)\nWer sind Sie\?$/);
});

test("the user can end a running call: it says goodbye and hangs up", async () => {
  const { talk, play } = conversation({ heard: ["Amt."] });
  await play(Buffer.concat([tone(600), quiet(1500)]));
  talk.cancel();
  await play(quiet(7000));
  assert.equal(await Promise.race([talk.done, "still on the line"]), "cancelled");
  assert.match(talk.transcript.at(-1).text, /Auf Wiederhören, einen schönen Tag noch\.$/);
});

test("a cancelled call ends even while the other side goes on talking", async () => {
  const { talk, play } = conversation({ heard: ["Amt.", "Ich schaue nach.", "Der Mietvertrag fehlt."] });
  await play(Buffer.concat([tone(600), quiet(1500)]));
  talk.cancel();
  await play(Buffer.concat([tone(800), quiet(1200), tone(800), quiet(1200), tone(3000)]));
  assert.equal(await Promise.race([talk.done, "still on the line"]), "cancelled");
  assert.equal(talk.transcript.at(-1).who, "agent");
});

test("the talk is translated line by line, and a missing line is asked for again", async () => {
  const answers = [["Добър ден."], ["Добър ден.", "Срокът е 10 януари."]];
  const llm = { json: async (_m, _s, _n, { problem }) => { const first = { lines: answers.shift() }; return problem(first) ? { lines: answers.shift() } : first; } };
  const lines = await translate({ ...job, callee: "Amt" }, [{ who: "them", text: "Guten Tag." }, { who: "agent", text: "Die Frist ist der 10. Januar." }], llm);
  assert.deepEqual(lines, [{ who: "them", text: "Добър ден." }, { who: "agent", text: "Срокът е 10 януари." }]);
  await assert.rejects(translate(job, [{ who: "them", text: "a" }], { json: async () => ({ lines: [] }) }), /exactly 1/);
});

test("a Cyrillic name is spoken in Latin letters on a German call", () => {
  assert.equal(checkJob({ ...job, client: "Иван Примеров" }, ["100"]).client, "Ivan Primerov");
  assert.equal(forCall("Юлия Щерева", "bg"), "Юлия Щерева");
  assert.equal(forCall("Grüße an Юлия Щерева.", "de"), "Grüße an Yuliya Shtereva.");
});

test("a report in the wrong language is asked for again", async () => {
  const answers = ["Alles geklärt.", "Всичко е изяснено."];
  const asked = [];
  vi.stubGlobal("fetch", async (_url, { body }) => {
    asked.push(JSON.parse(body).messages);
    return Response.json({ choices: [{ message: { content: JSON.stringify({ summary: answers.shift() }) } }] });
  });
  const llm = createLlm({ url: "http://test", model: "m" });
  const problem = (r) => !/[а-я]/.test(r.summary) && "write Bulgarian";
  assert.equal((await llm.json([{ role: "user", content: "x" }], { required: ["summary"] }, "report", { problem })).summary, "Всичко е изяснено.");
  assert.match(asked[1].at(-1).content, /write Bulgarian/);
  vi.unstubAllGlobals();
});

test("the translation is read against the original again, and a failed second look keeps the first", async () => {
  const talk = [{ who: "them", text: "Ich hätte Dienstag um 8 Uhr." }];
  const answers = [["Аз бих искал вторник в 8 часа."], ["Мога да ви предложа вторник в 8 часа"]];
  const seen = [];
  const prompts = [];
  const llm = { json: async (messages) => (prompts.push(messages[0].content), seen.push(messages.at(-1).content), { lines: answers[seen.length - 1] }) };
  assert.equal((await translate(job, talk, llm))[0].text, "Мога да ви предложа вторник в 8 часа.");
  assert.match(prompts[0], /номер на преписката/);
  assert.match(seen[1], /Ich hätte Dienstag[\s\S]*Аз бих искал/);

  for (const second of [() => { throw new Error("down"); }, () => ({ lines: ["Ein deutscher Satz."] }), () => ({ lines: [] })]) {
    let n = 0;
    const flaky = { json: async () => (n++ ? second() : { lines: ["Първи превод."] }) };
    assert.equal((await translate(job, talk, flaky))[0].text, "Първи превод.");
  }
});

test("the report is held against the talk, and a failed second look keeps the first", async () => {
  const talk = [{ who: "them", text: "Den Antrag bitte bis zum 10. Januar per E-Mail." }];
  const draft = { outcome: "solved", summary: "Искане и IBAN до 10 януари.", clarified: [], open: [], appointment: null, offers: [] };
  const checked = { ...draft, summary: "Искане по имейл до 10 януари.", vollmacht_required: false, vollmacht_email: "", vollmacht_reason: "" };
  const seen = [];
  const good = { json: async (messages, _s, name) => (seen.push(messages.at(-1).content), name === "report" ? draft : { checks: [], report: checked }) };
  assert.deepEqual(await writeReport(job, plan, talk, good), checked);
  assert.match(seen[1], /per E-Mail[\s\S]*Искане и IBAN/);

  for (const review of [() => { throw new Error("down"); }, () => ({ checks: [], report: { ...draft, summary: "Antrag per E-Mail." } }), () => ({ checks: [] })]) {
    const errors = [];
    const bad = { json: async (_m, _s, name) => (name === "report" ? draft : review()) };
    assert.deepEqual(await writeReport(job, plan, talk, bad, (kind) => errors.push(kind)), { ...draft, vollmacht_required: false, vollmacht_email: "", vollmacht_reason: "" });
    assert.deepEqual(errors, ["error"]);
  }
});

test("a number nobody said is not reported as an answer of the office", async () => {
  const talk = [{ who: "them", text: "Raten von 60 Euro, Antrag bis zum 10. Januar, Zimmer 214, um 10.30 Uhr." }];
  assert.deepEqual(unsaidNumbers("60 евро до 10.01.2027, стая 214, 10:30", talk), []);
  assert.deepEqual(unsaidNumbers("Дълг от 480 евро", talk), [480]);
  const report = { outcome: "solved", summary: "Готово.", clarified: ["Дълг от 480 евро.", "Вноски от 60 евро."], open: [], appointment: null, offers: [], vollmacht_required: false, vollmacht_email: "", vollmacht_reason: "" };
  const problems = [];
  const llm = { json: async (_m, _s, name, { problem }) => (name === "report" ? report : (problems.push(problem({ report })), { checks: [], report })) };
  assert.deepEqual((await writeReport(job, plan, talk, llm)).clarified, ["Вноски от 60 евро."]);
  assert.match(problems[0], /480/);
});

test("the model thinks only where nobody waits on the line", async () => {
  const bodies = [];
  vi.stubGlobal("fetch", async (_url, { body }) => {
    bodies.push(JSON.parse(body));
    return Response.json({ choices: [{ message: { content: '<think>{"a"}</think>{"ok":1}' } }] });
  });
  const llm = createLlm({ url: "http://test", model: "m", extra: { reasoning_effort: "none", seed: 1 } });
  assert.deepEqual(await llm.json([], { required: ["ok"] }, "x", { think: true }), { ok: 1 });
  await llm.json([], { required: ["ok"] }, "x");
  assert.deepEqual(bodies.map((b) => [b.reasoning_effort, b.seed]), [["low", 1], ["none", 1]]);
  vi.unstubAllGlobals();
});

test("a translated line ends the way the original does", async () => {
  const talk = ["Wer sind Sie?", "Ich rufe im …", "Bis Freitag", "Gut."].map((text) => ({ who: "them", text }));
  const llm = { json: async () => ({ lines: ["Кой сте вие.", "Обаждам се от...", "До петък", "Добре."] }) };
  assert.deepEqual((await translate(job, talk, llm)).map((l) => l.text), ["Кой сте вие?", "Обаждам се от…", "До петък.", "Добре."]);
});

test("after our goodbye the other side can say theirs before we hang up", async () => {
  const heard = ["Amt.", "Der Termin ist eingetragen.", "Nein, das war alles. Auf Wiederhören."];
  const { talk, play } = conversation({ heard, reply: "Vielen Dank. Auf Wiederhören. [ENDE]" });
  await play(Buffer.concat([tone(600), quiet(5000), tone(700), quiet(5500)]));
  assert.equal(await Promise.race([talk.done, "still on the line"]), "still on the line");
  await play(Buffer.concat([tone(900), quiet(2800)]));
  assert.equal(await Promise.race([talk.done, "still on the line"]), "completed");
  assert.match(talk.transcript.at(-1).text, /^Nein, das war alles/);
  assert.ok(endsWithGoodbye("Auf Wiederhören, Frau Testova."));
  assert.ok(!endsWithGoodbye("Tschüss, ach nein, bringen Sie noch den Ausweis mit."));
});

test("goes on at once after a listening noise that was misheard as a goodbye", async () => {
  const { talk, play } = conversation({ heard: ["Amt, guten Tag.", "Hm? Und tschüss."] });
  await play(Buffer.concat([tone(600), quiet(1000), tone(500), quiet(400)]));
  assert.ok(talk.talking);
  assert.equal(talk.metrics.backchannels, 1);
  assert.equal(talk.ending, false);
});

test("a report that a quotation mark ended too early is asked for again", () => {
  const report = { summary: "Попълнете формуляра.", clarified: ["Плащането се е върнало."], open: [] };
  assert.ok(!cutShort(report));
  assert.ok(!cutShort({ ...report, summary: "Попълнете „Съобщение за промяна“ до 20 януари." }));
  assert.match(cutShort({ ...report, summary: "Попълнете формуляр „Съобщение за промяна" }), /quotation/);
  assert.match(cutShort({ ...report, clarified: ["Плащането се е върнало.", "open"] }), /quotation/);
});

test("never speaks as the one who owes the money", async () => {
  for (const wrong of [
    "Ich möchte die offene Forderung von 480 Euro in Raten von maximal 60 Euro monatlich begleichen.",
    "Leider ist das zu viel, ich kann maximal 60 Euro im Monat anbieten.",
    "Wir zahlen das nächste Woche.",
    "Ich kann nicht mehr als 60 Euro im Monat zahlen.",
    "Ich biete 60 Euro monatlich an, mehr geht nicht.",
    "Wir können keine 80 Euro zahlen, aber 60 Euro.",
    "Ich möchte fragen, ob ich 60 Euro zahlen kann.",
    "60 Euro im Monat kann ich leisten.",
    "Ich stimme den 60 Euro im Monat zu.",
    "Ich nehme die 60 Euro an.",
    "Einverstanden, 60 Euro im Monat.",
    "Ivan Primerov möchte die Forderung in Raten begleichen.",
    "Ivan Primerov wird 60 Euro zahlen.",
    "Ich zahle 60 Euro im Monat, wie besprochen.",
    "Wie vereinbart zahlen wir 60 Euro.",
    "Herr Primerov zahlt 60 Euro im Monat.",
  ]) assert.ok(speaksAsDebtor(wrong), wrong);
  for (const right of [
    "Ich möchte fragen, ob Ivan Primerov in Raten zahlen kann.",
    "Ich kann keine Zahlung versprechen.",
    "Mehr als 60 Euro im Monat wäre für Ivan Primerov nicht möglich.",
    "Ich möchte wissen, warum die Zahlung für November nicht angekommen ist.",
    "Ich möchte gerne wissen, wann Sie das Guthaben überweisen.",
    "Frau Testova möchte wissen, wann Sie zahlen.",
    "Ich nehme nichts auf.",
    "Verstehe, das Kindergeld wurde im November nicht bezahlt, und ich habe noch eine Frage.",
    "Wir haben die Zahlung für November nicht erhalten.",
    "Wäre eine Ratenzahlung möglich, und wenn ja, mit welchem Betrag?",
    "Ich rufe wegen des Kindergeldes an. Wann kommt die Entscheidung?",
  ]) assert.ok(!speaksAsDebtor(right), right);

  for (const [better, expected] of [["Wären für Maria Testova höchstens 60 Euro im Monat möglich?", /höchstens 60 Euro/], ["Ich zahle 60 Euro.", /Welche Ratenzahlung wäre für Maria Testova möglich/]]) {
    const stream = async function* (messages) {
      yield messages[0].content.includes("nicht der Kunde, zahlt nichts") ? better : "Ich kann 60 Euro im Monat anbieten.";
    };
    const { talk, play } = conversation({ heard: ["Amt.", "Mindestens 80 Euro."], stream });
    for (let i = 0; i < 2; i++) await play(Buffer.concat([tone(700), quiet(6000)]));
    assert.match(talk.transcript.at(-1).text, expected);
    assert.ok(!talk.transcript.some((t) => /anbieten/.test(t.text)));
  }
});

test("a slow debtor rewrite does not stall the talk: the next sentences go on while the model works", async () => {
  let releaseRewrite;
  const stream = async function* (messages) {
    const prompt = messages[0].content;
    if (prompt.includes("nicht der Kunde, zahlt nichts")) {
      await new Promise((r) => (releaseRewrite = r)); // the model is slow: 3 s
      yield "Wären für Maria Testova höchstens 60 Euro im Monat möglich?";
      return;
    }
    if (messages.at(-1).content === "Mindestens 80 Euro.") yield "Ich kann 60 Euro im Monat anbieten.";
    else yield "Verstanden, danke für die Auskunft.";
  };
  const { talk, play } = conversation({ heard: ["Amt.", "Mindestens 80 Euro."], stream });
  await play(Buffer.concat([tone(700), quiet(6000)])); // the office speaks: the debtor sentence starts the rewrite
  await tick();
  // The talk goes on while the rewrite is still running: the next turn is answered without waiting.
  await play(Buffer.concat([tone(700), quiet(6000)]));
  assert.ok(talk.transcript.some((t) => t.who === "them" && /80 Euro/.test(t.text)));
  assert.ok(!talk.transcript.some((t) => t.who === "agent" && /höchstens 60/.test(t.text)));
  releaseRewrite();
  await tick();
  await play(Buffer.concat([tone(700), quiet(6000)]));
  // The result is applied when it is ready, in the order of the conversation.
  assert.ok(talk.transcript.some((t) => t.who === "agent" && /höchstens 60/.test(t.text)));
  assert.ok(!talk.transcript.some((t) => t.who === "agent" && /anbieten/.test(t.text)));
});

test("an error or timeout from the debtor rewrite does not stop the call", async () => {
  const stream = async function* (messages) {
    if (messages[0].content.includes("nicht der Kunde, zahlt nichts")) throw new Error("llm timeout");
    if (messages.at(-1).content === "Mindestens 80 Euro.") yield "Ich kann 60 Euro im Monat anbieten.";
    else yield "Alles ist geklärt. Auf Wiederhören. [ENDE]";
  };
  const { talk, play } = conversation({ heard: ["Amt.", "Mindestens 80 Euro.", "Alles ist geklärt. Auf Wiederhören. [ENDE]"], stream });
  await play(Buffer.concat([tone(700), quiet(6000)]));
  await play(Buffer.concat([tone(700), quiet(6000)]));
  await play(Buffer.concat([tone(700), quiet(6000)]));
  // The fallback question was spoken and the call went on to its end.
  assert.ok(talk.transcript.some((t) => t.who === "agent" && /Welche Ratenzahlung wäre für Maria Testova möglich/.test(t.text)));
  assert.ok(talk.transcript.some((t) => t.who === "agent" && /Wiederhören/.test(t.text)));
  assert.ok(!talk.transcript.some((t) => t.who === "agent" && /anbieten/.test(t.text)));
});

test("a debtor rewrite that arrives after the call closed is not spoken", async () => {
  let releaseRewrite;
  const stream = async function* (messages) {
    const prompt = messages[0].content;
    if (prompt.includes("nicht der Kunde, zahlt nichts")) {
      await new Promise((r) => (releaseRewrite = r));
      yield "Wären für Maria Testova höchstens 60 Euro im Monat möglich?";
      return;
    }
    if (messages.at(-1).content === "Mindestens 80 Euro.") yield "Ich kann 60 Euro im Monat anbieten.";
    else yield "Alles ist geklärt. Auf Wiederhören. [ENDE]";
  };
  const { talk, play } = conversation({ heard: ["Amt.", "Mindestens 80 Euro.", "Alles ist geklärt. Auf Wiederhören. [ENDE]"], stream });
  await play(Buffer.concat([tone(700), quiet(6000)])); // the office answers
  await tick();
  await play(Buffer.concat([tone(700), quiet(6000)])); // the debtor sentence starts the rewrite
  await tick();
  await play(Buffer.concat([tone(700), quiet(6000)])); // the call ends: goodbye and [ENDE]
  assert.ok(talk.ending || talk.closing);
  releaseRewrite();
  await tick();
  await play(Buffer.concat([tone(700), quiet(6000)]));
  // The late result did not make the agent speak again.
  assert.ok(!talk.transcript.some((t) => t.who === "agent" && /höchstens 60/.test(t.text)));
});

test("of two debtor rewrites only the newest is applied", async () => {
  let releaseFirst;
  let count = 0;
  const stream = async function* (messages) {
    const prompt = messages[0].content;
    if (prompt.includes("nicht der Kunde, zahlt nichts")) {
      count++;
      if (count === 1) {
        await new Promise((r) => (releaseFirst = r)); // the first rewrite is slow
        yield "Ich zahle 60 Euro im Monat."; // an old result that must not overtake
        return;
      }
      yield "Wären für Maria Testova höchstens 60 Euro im Monat möglich?";
      return;
    }
    if (messages.at(-1).content === "Mindestens 80 Euro.") yield "Ich kann 60 Euro im Monat anbieten.";
    else yield "Ich biete 60 Euro monatlich an, mehr geht nicht.";
  };
  const { talk, play } = conversation({ heard: ["Amt.", "Mindestens 80 Euro.", "Nein, mehr nicht."], stream });
  await play(Buffer.concat([tone(700), quiet(6000)])); // first debtor sentence: slow rewrite starts
  await tick();
  await play(Buffer.concat([tone(700), quiet(6000)])); // second debtor sentence: newer rewrite starts
  await tick();
  releaseFirst();
  await tick();
  await play(Buffer.concat([tone(700), quiet(6000)]));
  // Only the newest result is spoken; the older one did not overtake the conversation.
  assert.ok(talk.transcript.some((t) => t.who === "agent" && /höchstens 60/.test(t.text)));
  assert.ok(!talk.transcript.some((t) => t.who === "agent" && /Ich zahle 60 Euro im Monat/.test(t.text)));
});

test("waits for the answer after repeating a date instead of saying goodbye at once", async () => {
  const replies = ["Also bis zum 20. Januar per Post. Vielen Dank. Auf Wiederhören. [ENDE]", "Vielen Dank. Auf Wiederhören. [ENDE]"];
  const { talk, play } = conversation({ heard: ["Amt.", "Bis zum 20. Januar per Post.", "Ja, genau."], stream: async function* () { yield replies.shift(); } });
  for (let i = 0; i < 2; i++) await play(Buffer.concat([tone(700), quiet(6000)]));
  assert.ok(!talk.ending);
  assert.ok(!talk.transcript.some((t) => t.who === "agent" && /Wiederhören/.test(t.text)));
  await play(Buffer.concat([tone(700), quiet(4000)]));
  assert.ok(talk.ending);
});

test("a Vollmacht refusal: no arguing, the email is asked for and repeated for confirmation", async () => {
  const stream = async function* (messages) {
    const last = messages.at(-1).content;
    const system = messages[0].content;
    // The caller gave the email: confirm it.
    if (last.includes("peter punkt testow")) {
      yield "Peter punkt testow at gmail punkt com. Habe ich das richtig notiert?";
      return;
    }
    // The system prompt carries the Vollmacht rule: refuse and ask for the email.
    if (system.includes("unterschreibt die Vollmacht in Horizon")) {
      yield "Das entscheidet Frau Testova selbst. Bei Zustimmung: Frau Testova unterschreibt die Vollmacht in Horizon und schickt sie Ihnen. An welche E-Mail-Adresse soll die Vollmacht gehen?";
      return;
    }
    yield "Vielen Dank. Auf Wiederhören. [ENDE]";
  };
  // Direct: the agent opens itself after the greeting wait, then the office demands a Vollmacht, then the caller gives the email.
  const { talk, play } = conversation({ heard: ["Wir brauchen eine Vollmacht von Ihnen.", "peter punkt testow at gmail punkt com."], stream });
  // The introduction is said by the agent itself: feed silence so tickSilence fires open(), then play the frames out.
  for (let i = 0; i < 800; i++) { talk.nextFrame(); talk.hear(Buffer.alloc(320)); await tick(); }
  assert.ok(talk.transcript.some((t) => t.who === "agent" && /mithören/.test(t.text)), "the introduction was heard to the end");
  // The office demands a Vollmacht: tone then silence, then keep feeding frames so the agent answer gets spoken.
  await play(Buffer.concat([tone(700), quiet(6000)]));
  for (let i = 0; i < 800; i++) { talk.nextFrame(); talk.hear(Buffer.alloc(320)); await tick(); }
  assert.ok(talk.transcript.some((t) => t.who === "agent" && /unterschreibt die Vollmacht in Horizon/.test(t.text)));
  assert.ok(talk.transcript.some((t) => t.who === "agent" && /An welche E-Mail-Adresse/.test(t.text)));
  assert.ok(!talk.transcript.some((t) => t.who === "agent" && /Warum nicht|Kein Vollmacht|Das ist doch|Aber|Wieso/.test(t.text)));
  // The caller gives the email: the agent repeats it for confirmation.
  await play(Buffer.concat([tone(700), quiet(6000)]));
  for (let i = 0; i < 800; i++) { talk.nextFrame(); talk.hear(Buffer.alloc(320)); await tick(); }
  // Wait for the async LLM answer to be spoken: feed frames until the confirmation appears, with a timeout.
  const deadline = Date.now() + 15000;
  while (!talk.transcript.some((t) => t.who === "agent" && /richtig notiert/.test(t.text))) {
    if (Date.now() > deadline) break;
    talk.nextFrame();
    talk.hear(Buffer.alloc(320));
    await tick();
  }
  assert.ok(talk.transcript.some((t) => t.who === "agent" && /Peter punkt testow at gmail punkt com/.test(t.text)));
  assert.ok(talk.transcript.some((t) => t.who === "agent" && /richtig notiert/.test(t.text)));
}, 20000);

test("the Vollmacht report fields: required with email, required without email, and a plain talk", () => {
  const talk = [{ who: "office", text: "Wir brauchen eine Vollmacht." }, { who: "caller", text: "Sie können sie an maria punkt testow bei example punkt com schicken." }];
  const withEmail = vollmachtFields({ vollmacht_required: true, vollmacht_email: "maria.testow@example.com", vollmacht_reason: "Die Kanzlei darf ohne Vollmacht keine Akte einsehen." }, talk);
  assert.equal(withEmail.vollmacht_required, true);
  assert.equal(withEmail.vollmacht_email, "maria.testow@example.com");
  assert.equal(withEmail.vollmacht_reason, "Die Kanzlei darf ohne Vollmacht keine Akte einsehen.");

  const noEmail = vollmachtFields({ vollmacht_required: true, vollmacht_email: "", vollmacht_reason: "Die Kanzlei darf ohne Vollmacht keine Akte einsehen." }, talk);
  assert.equal(noEmail.vollmacht_required, true);
  assert.equal(noEmail.vollmacht_email, "");
  assert.equal(noEmail.vollmacht_reason, "Die Kanzlei darf ohne Vollmacht keine Akte einsehen.");

  const invented = vollmachtFields({ vollmacht_required: true, vollmacht_email: "irgendwer@example.com", vollmacht_reason: "Ohne Vollmacht nichts." }, talk);
  assert.equal(invented.vollmacht_email, ""); // nobody said this address in the talk

  const plain = vollmachtFields({ vollmacht_required: false, vollmacht_email: "", vollmacht_reason: "" }, [{ who: "office", text: "Die Zahlung kommt in 14 Tagen." }]);
  assert.equal(plain.vollmacht_required, false);
  assert.equal(plain.vollmacht_email, "");
  assert.equal(plain.vollmacht_reason, "");
});
