#!/usr/bin/env node
// Calls with the jobs Horizon makes from its cases, through the same door Horizon uses, on the local test line.
// Usage: node horizon-calls.mjs <out folder>      Results: <out folder>/horizon-results.json, as Horizon gets them.
import { randomBytes } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";

import { runCall } from "../agent.mjs";
import { createTts } from "../backends.mjs";
import { loadConfig } from "../config.mjs";
import { createPhoneServer } from "../server.mjs";
import { startOffice } from "./office.mjs";
import { SCENARIOS } from "./scenarios.mjs";

const out = process.argv[2];
const jobs = JSON.parse(await readFile(new URL("./horizon-jobs.json", import.meta.url), "utf8"));
const voice = createTts({ kind: process.env.OFFICE_TTS_KIND ?? "piper", url: process.env.OFFICE_TTS_URL, voice: process.env.OFFICE_TTS_VOICE, key: process.env.TTS_KEY, lang: "de", languageCode: "de-DE" });
const token = randomBytes(24).toString("hex");
const config = { ...loadConfig(), dataDir: out, allowedNumbers: Object.values(jobs).map((job) => job.number) };
let t0 = 0;
const log = (kind, text) => console.log(`${((Date.now() - t0) / 1000).toFixed(1).padStart(6)}s ${kind}: ${text}`);
const server = createPhoneServer({ config, token, log: console.log, call: (job, settings, _, id, control) => runCall(job, settings, log, id, control) });
await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
const door = `http://127.0.0.1:${server.address().port}/calls`;
const ask = (url, init = {}) => fetch(url, { ...init, headers: { authorization: `Bearer ${token}`, "content-type": "application/json" } });

const results = {};
for (const [name, job] of Object.entries(jobs)) {
  console.log(`\n=== ${name}`);
  t0 = Date.now();
  await mkdir(path.join(out, job.id), { recursive: true });
  const office = startOffice({ port: 9093, steps: SCENARIOS[name].steps, tts: voice, wavPath: path.join(out, job.id, "both-sides.wav"), log });
  const sent = await ask(door, { method: "POST", body: JSON.stringify(job) });
  if (!sent.ok) throw new Error(`${name}: ${sent.status} ${await sent.text()}`);
  let state;
  do {
    await new Promise((resolve) => setTimeout(resolve, 2000));
    state = await (await ask(`${door}/${job.id}`)).json();
  } while (state.state === "waiting" || state.state === "calling");
  results[name] = state;
  console.log(JSON.stringify(state, null, 1));
  if (state.report && state.report.outcome !== "not_reached") console.log(JSON.stringify(await office));
}
await writeFile(path.join(out, "horizon-results.json"), `${JSON.stringify(results, null, 2)}\n`);
process.exit(Object.values(results).every((r) => r.state === "done" && r.report.outcome !== "not_reached") ? 0 : 1);
