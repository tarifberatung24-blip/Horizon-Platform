#!/usr/bin/env node
// Places real calls over the local test line. Usage: node run.mjs <out folder> [scenario ...]
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";

import { runCall } from "../agent.mjs";
import { createTts } from "../backends.mjs";
import { loadConfig } from "../config.mjs";
import { startOffice } from "./office.mjs";
import { SCENARIOS } from "./scenarios.mjs";

const [out, ...names] = process.argv.slice(2);
const voice = createTts({
  kind: process.env.OFFICE_TTS_KIND ?? "piper",
  url: process.env.OFFICE_TTS_URL,
  voice: process.env.OFFICE_TTS_VOICE,
  key: process.env.TTS_KEY,
  lang: "de",
  languageCode: "de-DE",
});
for (const name of names.length ? names : Object.keys(SCENARIOS)) {
  const { job, steps } = SCENARIOS[name];
  const folder = path.join(out, name);
  await mkdir(folder, { recursive: true });
  const t0 = Date.now();
  const lines = [];
  const log = (kind, text) => {
    lines.push(`${((Date.now() - t0) / 1000).toFixed(1).padStart(6)}s ${kind}: ${text}`);
    console.log(lines.at(-1));
  };
  console.log(`\n=== ${name}`);
  const config = { ...loadConfig(), allowedNumbers: [job.number], dataDir: folder };
  const office = startOffice({ port: 9093, steps, tts: voice, wavPath: path.join(folder, "both-sides.wav"), log });
  const { report } = await runCall(job, config, log);
  const heard = report.outcome === "not_reached" ? null : await office;
  await writeFile(path.join(folder, "log.txt"), `${lines.join("\n")}\n`);
  console.log(JSON.stringify({ outcome: report.outcome, ended: report.ended, recordingAllowed: report.recordingAllowed, recording: report.recording, summary: report.summary, clarified: report.clarified, open: report.open, appointment: report.appointment, offers: report.offers, retold: report.retold, agentSide: report.metrics, officeSide: heard }, null, 1));
}
