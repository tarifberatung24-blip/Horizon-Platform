#!/usr/bin/env node
// Usage: node agent.mjs job.json
// job.json: { "number", "client", "callee", "task", "context"?, "callLanguage"?, "reportLanguage"? }
import { randomUUID } from "node:crypto";
import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import net from "node:net";
import path from "node:path";
import { pathToFileURL } from "node:url";

import { pcmToWav } from "./audio.mjs";
import { PhoneLine } from "./audiosocket.mjs";
import { createLlm, createStt, createTts } from "./backends.mjs";
import { loadConfig } from "./config.mjs";
import { Conversation } from "./conversation.mjs";
import { forCall, inScriptOf, language } from "./languages.mjs";
import { PLAN_SCHEMA, REPORT_SCHEMA, REVIEW_SCHEMA, planPrompt, reportPrompt, reviewPrompt } from "./prompts.mjs";
import { redheadCheck } from "./redhead/check.mjs";
import { learn, readLessons } from "./redhead/learned.mjs";
import { speakConversation, translate } from "./retell.mjs";

export function checkJob(input, allowedNumbers) {
  const job = { callLanguage: "de", reportLanguage: "bg", context: "", ...input };
  for (const field of ["number", "client", "callee", "task"]) {
    if (typeof job[field] !== "string" || !job[field].trim()) throw new Error(`job.${field} is missing`);
  }
  language(job.callLanguage);
  language(job.reportLanguage);
  if (!/^\+?\d{2,15}$/.test(job.number)) throw new Error("job.number is not a phone number");
  if (!allowedNumbers.includes(job.number)) throw Object.assign(new Error(`calling ${job.number} is not allowed (ALLOWED_NUMBERS)`), { code: "NUMBER_NOT_ALLOWED" });
  if (job.confirm !== undefined) {
    const { date, time, place = "" } = job.confirm ?? {};
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || Number.isNaN(Date.parse(date)) || !/^\d{2}:\d{2}$/.test(time) || typeof place !== "string") throw new Error("job.confirm is not a date and time");
    job.confirm = { date, time, place: place.slice(0, 200) };
  }
  job.client = forCall(job.client, job.callLanguage);
  return job;
}

/** The office says day and month; the year is the next time that date comes round. */
export function appointmentDate(a, now = new Date()) {
  if (!a) return null;
  const two = (n) => String(n).padStart(2, "0");
  const today = new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Berlin" }).format(now);
  let year = Number(today.slice(0, 4));
  if (`${year}-${two(a.month)}-${two(a.day)}` < today) year++;
  const real = new Date(Date.UTC(year, a.month - 1, a.day));
  if (real.getUTCMonth() !== a.month - 1) return null;
  return { date: `${year}-${two(a.month)}-${two(a.day)}`, time: `${two(a.hour)}:${two(a.minute)}`, place: a.place };
}

async function dial(config, job, id) {
  const body = [
    `Channel: ${config.dialTemplate.replace("{number}", job.number)}`,
    "Context: phone-agent",
    "Extension: talk",
    "Priority: 1",
    "MaxRetries: 0",
    `WaitTime: ${config.ringSeconds}`,
    `Setvar: AGENT_CALL_ID=${id}`,
    `Setvar: AGENT_ADDRESS=127.0.0.1:${config.port}`,
    "",
  ].join("\n");
  // Asterisk reads the folder at once, so the file has to appear there complete.
  const draft = path.join(path.dirname(config.spoolDir), `${id}.draft`);
  await writeFile(draft, body);
  await rename(draft, path.join(config.spoolDir, `${id}.call`));
}

/** Lets the user call it off at any moment: before the phone rings, while it rings, or in the middle of the talk. */
export class CallControl {
  cancelled = false;
  talk = null;
  cancel() {
    this.cancelled = true;
    this.talk?.cancel();
  }
}

/** Numbers in a text that nobody said on the phone. Months may be written as numbers and years added. */
export function unsaidNumbers(text, transcript) {
  const numbers = (t) => (t.match(/\d+/g) ?? []).map(Number);
  const said = new Set(numbers(transcript.map((t) => t.text).join(" ")));
  return numbers(text).filter((n) => n > 12 && !said.has(n) && !(n > 2000 && n < 2100));
}

/** A quotation mark inside a text can end it early: the rest of the report is lost and field names land in the lists. */
export function cutShort(report) {
  const texts = [report.summary, ...report.clarified, ...report.open];
  const cut = texts.some((t) => (t.match(/„/g) ?? []).length > (t.match(/[“”]/g) ?? []).length || REPORT_SCHEMA.required.includes(t.trim()) || !/[\p{L}\d]/u.test(t));
  return cut && "a quotation mark ended a text too early. Write every text whole and without any quotation marks";
}

/** The Vollmacht fields: an email counts only when someone really said it in the talk, and a reason only with a Vollmacht. */
export function vollmachtFields(report, transcript) {
  // The recogniser writes "punkt" for the dot, "at" for the @ and "bei" for nothing.
  const spoken = transcript.map((t) => t.text).join(" ").toLowerCase()
    .replace(/\s+(?:punkt|at)\s+/g, (m) => (m.trim() === "at" ? "@" : "."));
  // "maria punkt testow bei example punkt com" becomes "maria.testow@example.com".
  const spelled = spoken
    .replace(/([\w.+-]+)\s+bei\s+([\w-]+(?:\.[\w-]+)+)/g, (all, left, domain) => `${left}@${domain}`)
    .replace(/([\w.+-]+)\s+(?:punkt|at)\s+([\w-]+(?:\s+(?:punkt|at)\s+[\w-]+)*)/g, (all, left, right) => `${left}@${right.replace(/\s+(?:punkt|at)\s+/g, ".")}`);
  const said = new Set([...spoken.matchAll(/[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g)].map((m) => m[0]));
  for (const m of spelled.matchAll(/[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g)) said.add(m[0]);
  const email = typeof report.vollmacht_email === "string" ? report.vollmacht_email.trim() : "";
  const known = !email || [...said].some((e) => e.toLowerCase() === email.toLowerCase());
  const required = report.vollmacht_required === true;
  return {
    vollmacht_required: required,
    vollmacht_email: required && known ? email : "",
    vollmacht_reason: required ? String(report.vollmacht_reason ?? "").trim() : "",
  };
}

/** The report, then a second look that holds every statement against the talk. If that look fails, the first version stays. */
export async function writeReport(job, plan, transcript, llm, log = () => {}) {
  const wrongScript = (r) => !inScriptOf(r.summary, job.reportLanguage) && `write every text in ${language(job.reportLanguage).name}`;
  const incomplete = (r) => REPORT_SCHEMA.required.some((k) => !(k in (r ?? {}))) && "report is incomplete";
  const unsaid = (r) => {
    const found = r.clarified.flatMap((c) => unsaidNumbers(c, transcript));
    return found.length > 0 && `clarified names ${found.join(", ")}, which nobody said on the phone. Keep the answer, leave out the number`;
  };
  const draft = await llm.json(reportPrompt(job, plan, transcript), REPORT_SCHEMA, "report", { problem: (r) => incomplete(r) || wrongScript(r) || cutShort(r) });
  let report = draft;
  try {
    const review = await llm.json(reviewPrompt(job, plan, transcript, draft), REVIEW_SCHEMA, "review", {
      maxTokens: 16_000,
      think: true,
      problem: ({ report }) => incomplete(report) || wrongScript(report) || cutShort(report) || unsaid(report),
    });
    const unusable = incomplete(review.report) || wrongScript(review.report) || cutShort(review.report);
    if (unusable) throw new Error(unusable);
    report = review.report;
  } catch (error) {
    log("error", `the second look at the report failed: ${error.message}`);
  }
  return { ...report, ...vollmachtFields(report, transcript), clarified: report.clarified.filter((c) => !unsaidNumbers(c, transcript).length) };
}

/** What the office offered, each time once, the earliest first. */
export function offeredTimes(offers, now = new Date()) {
  const times = offers.flatMap((offer) => appointmentDate(offer, now) ?? []);
  const at = ({ date, time }) => `${date} ${time}`;
  return [...new Map(times.map((t) => [at(t), t])).values()].sort((a, b) => at(a).localeCompare(at(b)));
}

/** The talk in the user's language as a sound file. The report must never wait for it or fail with it. */
async function retell(job, transcript, llm, config, folder, log) {
  const voices = job.reportLanguage === job.callLanguage ? null : config.retell(job.reportLanguage);
  if (!voices) return null;
  try {
    log("event", `retelling the talk (${job.reportLanguage})`);
    const lines = await translate(job, transcript, llm, log);
    await writeFile(path.join(folder, "retold.wav"), await speakConversation(lines, voices), { mode: 0o600 });
    return lines;
  } catch (error) {
    log("error", `retelling failed: ${error.message}`);
    return null;
  }
}

export async function runCall(input, config, log = () => {}, id = randomUUID(), control = new CallControl()) {
  // What earlier checks caught goes into this call.
  const job = { ...checkJob(input, config.allowedNumbers), lessons: await readLessons(config.dataDir) };
  const llm = createLlm(config.llm);
  const stt = createStt(config.stt);
  const tts = createTts(config.tts(job.callLanguage));
  const startedAt = new Date();

  log("event", "preparing the call");
  const plan = await llm.json(planPrompt(job), PLAN_SCHEMA, "plan");
  const talk = new Conversation({ job, plan, stt, tts, llm, maxCallMs: config.maxCallMs, log });

  const answered = !control.cancelled && await new Promise((resolve, reject) => {
    const server = net.createServer((socket) => {
      let known = false;
      const line = new PhoneLine(socket, {
        onId: (uuid) => {
          if (uuid !== id) return line.close();
          clearTimeout(timer);
          if (control.cancelled) {
            line.close();
            server.close();
            return resolve(false);
          }
          known = true;
          control.talk = talk;
          log("event", "answered");
        },
        onFrame: (frame) => known && talk.hear(frame),
        nextFrame: () => (known ? talk.nextFrame() : null),
        onClose: () => {
          if (!known) return;
          talk.stop();
          server.close();
          resolve(true);
        },
      });
      talk.done.then(() => line.hangup());
    });
    const timer = setTimeout(() => {
      server.close();
      resolve(false);
    }, (config.ringSeconds + 5) * 1000);
    server.on("error", reject);
    server.listen(config.port, "127.0.0.1", () => dial(config, job, id).catch(reject));
  });

  const folder = path.join(config.dataDir, id);
  await mkdir(folder, { recursive: true, mode: 0o700 });
  const base = { id, job, plan, startedAt: startedAt.toISOString(), seconds: Math.round(talk.elapsedMs / 1000) };
  let report;
  if (!answered) {
    report = { ...base, outcome: control.cancelled ? "cancelled" : "not_reached" };
  } else {
    await talk.consentCheck;
    log("event", "writing the report");
    const result = await writeReport(job, plan, talk.transcript, llm, log);
    const pcm = talk.recording();
    if (pcm) await writeFile(path.join(folder, "recording.wav"), pcmToWav(pcm), { mode: 0o600 });
    const retold = pcm ? await retell(job, talk.transcript, llm, config, folder, log) : null;
    // The independent look at what was really said, before the client reads the report.
    const check = redheadCheck({ job, transcript: talk.transcript, report: result, recorded: Boolean(pcm) });
    await learn(config.dataDir, check).catch((error) => log("error", `could not keep the lesson: ${error.message}`));
    report = {
      ...base,
      check,
      ended: await talk.done,
      recordingAllowed: talk.consent === "yes",
      recording: pcm ? "recording.wav" : null,
      ...result,
      appointment: appointmentDate(result.appointment, startedAt),
      offers: result.appointment ? [] : offeredTimes(result.offers, startedAt),
      // Without a "yes" the words are not kept either, only the report.
      transcript: pcm ? talk.transcript.map(({ who, text, atMs }) => ({ who, text, atMs })) : undefined,
      retold,
      metrics: talk.metrics,
    };
  }
  await writeFile(path.join(folder, "report.json"), `${JSON.stringify(report, null, 2)}\n`, { mode: 0o600 });
  return { report, folder };
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  const t0 = Date.now();
  const log = (kind, text) => console.log(`${((Date.now() - t0) / 1000).toFixed(1).padStart(6)}s ${kind}: ${text}`);
  const job = JSON.parse(await readFile(process.argv[2], "utf8"));
  const { report, folder } = await runCall(job, loadConfig(), log);
  console.log(JSON.stringify(report, null, 2));
  console.log(`saved in ${folder}`);
}
