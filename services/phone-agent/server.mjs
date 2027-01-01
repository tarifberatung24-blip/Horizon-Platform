#!/usr/bin/env node
// The door for Horizon: takes a call job, makes the calls one after another, hands out the report.
// POST /calls {id, number, client, callee, task, ...}  ·  GET /calls/<id>  ·  POST /calls/<id>/cancel
// GET /calls/<id>/live?from=<frame>: the talk while it goes on, 16-bit sound at 8000 Hz, once the other side agreed
// GET /calls/<id>/recording and /retold  ·  DELETE /calls/<id>/sound once Horizon has stored both
import { createHash, timingSafeEqual } from "node:crypto";
import { readFile, rm, writeFile } from "node:fs/promises";
import http from "node:http";
import path from "node:path";
import { pathToFileURL } from "node:url";

import { CallControl, checkJob, runCall } from "./agent.mjs";
import { loadConfig } from "./config.mjs";

const ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const FIELDS = ["number", "client", "callee", "task", "context", "callLanguage", "reportLanguage", "confirm"];
const MAX_BODY = 64_000;
/** One line, one call at a time: waiting + calling together may not grow past this. */
const maxQueue = (config) => {
  const configured = Number(config.maxQueue ?? process.env.PHONE_AGENT_MAX_QUEUE);
  return Number.isFinite(configured) && configured > 0 ? configured : 5;
};
const SOUNDS = { recording: "recording.wav", retold: "retold.wav" };

const digest = (text) => createHash("sha256").update(text).digest();

async function readBody(req) {
  const parts = [];
  let size = 0;
  for await (const part of req) {
    size += part.length;
    if (size > MAX_BODY) throw Object.assign(new Error("too large"), { code: "TOO_LARGE" });
    parts.push(part);
  }
  return JSON.parse(Buffer.concat(parts).toString("utf8"));
}

/** What the user gets to see. The transcript and the measurements stay here. */
const forHorizon = ({ check, outcome, ended, seconds, startedAt, recordingAllowed, recording, retold, summary, clarified, open, appointment, offers, vollmacht_required, vollmacht_email, vollmacht_reason }) => ({
  outcome, ended, seconds, startedAt, recordingAllowed, recording: Boolean(recording), retold: Boolean(retold), summary, clarified, open, appointment, offers,
  vollmacht_required: Boolean(vollmacht_required), vollmacht_email: vollmacht_email ?? "", vollmacht_reason: vollmacht_reason ?? "",
  ...(check ? { check } : {}),
});

export function createPhoneServer({ config, token, call = runCall, log = () => {} }) {
  if (!token || token.length < 24) throw new Error("PHONE_AGENT_TOKEN is missing or shorter than 24 characters");
  const expected = digest(`Bearer ${token}`);
  const states = new Map(); // id -> "waiting" | "calling" | "failed"; a finished call is its report on disk
  const controls = new Map(); // id -> CallControl of a call that is not over yet
  let line = Promise.resolve(); // one phone line, so one call at a time

  const report = async (id) => {
    try {
      return JSON.parse(await readFile(path.join(config.dataDir, id, "report.json"), "utf8"));
    } catch (error) {
      if (error.code === "ENOENT") return null;
      throw error;
    }
  };

  async function accept(req) {
    const input = await readBody(req).catch((error) => ({ error }));
    if (input?.error) return [input.error.code === "TOO_LARGE" ? 413 : 400, { code: "INVALID_JOB" }];
    const id = input?.id;
    if (!ID.test(id ?? "")) return [400, { code: "INVALID_JOB" }];
    // The same request sent twice must not ring twice.
    if (states.has(id)) return [200, { id, state: states.get(id) }];
    if (await report(id)) return [200, { id, state: "done" }];
    let job;
    try {
      // A call that follows an earlier one goes to the same number. Horizon does not keep the number.
      if (input.follows !== undefined) {
        const earlier = ID.test(input.follows) ? await report(input.follows) : null;
        if (!earlier) return [404, { code: "NOT_FOUND" }];
        input.number = earlier.job.number;
      }
      job = checkJob(Object.fromEntries(FIELDS.filter((f) => input[f] !== undefined).map((f) => [f, input[f]])), config.allowedNumbers);
      config.tts(job.callLanguage);
    } catch (error) {
      return [error.code === "NUMBER_NOT_ALLOWED" ? 403 : 400, { code: error.code ?? "INVALID_JOB" }];
    }
    if (states.has(id)) return [200, { id, state: states.get(id) }];
    // One line: the queue counts waiting and calling together, so it cannot grow without limit.
    if ([...states.values()].filter((s) => s === "waiting" || s === "calling").length >= maxQueue(config)) return [429, { error: "line_busy" }];
    states.set(id, "waiting");
    const control = new CallControl();
    controls.set(id, control);
    line = line.then(async () => {
      states.set(id, "calling");
      try {
        await call(job, config, () => {}, id, control);
        states.delete(id);
        log(`call ${id} finished`);
      } catch (error) {
        states.set(id, "failed");
        log(`call ${id} failed: ${error.message}`);
      }
      controls.delete(id);
    });
    return [202, { id, state: "waiting" }];
  }

  return http.createServer(async (req, res) => {
    const send = (status, body) => {
      res.writeHead(status, { "content-type": "application/json", "cache-control": "no-store" });
      res.end(JSON.stringify(body));
    };
    try {
      if (!timingSafeEqual(digest(req.headers.authorization ?? ""), expected)) return send(401, { code: "UNAUTHORIZED" });
      const url = new URL(req.url, "http://phone");
      const [, root, id, extra, more] = url.pathname.split("/");
      if (root !== "calls" || more !== undefined) return send(404, { code: "NOT_FOUND" });
      if (req.method === "POST" && id === undefined) return send(...(await accept(req)));
      if (!ID.test(id ?? "")) return send(404, { code: "NOT_FOUND" });
      if (req.method === "POST" && extra === "cancel") {
        const control = controls.get(id);
        control?.cancel();
        return control ? send(202, { id, state: states.get(id) }) : send(404, { code: "NOT_FOUND" });
      }
      if (req.method === "DELETE" && extra === "sound") {
        const kept = await report(id);
        if (!kept) return send(404, { code: "NOT_FOUND" });
        const folder = path.join(config.dataDir, id);
        await Promise.all(Object.values(SOUNDS).map((file) => rm(path.join(folder, file), { force: true })));
        await writeFile(path.join(folder, "report.json"), JSON.stringify({ ...kept, recording: null, retold: null, transcript: undefined }), { mode: 0o600 });
        return send(200, { id });
      }
      if (req.method !== "GET") return send(404, { code: "NOT_FOUND" });
      if (extra === "live") {
        const live = controls.get(id)?.talk?.live(Number(url.searchParams.get("from") ?? NaN));
        if (!live) return send(states.has(id) ? 202 : 404, { code: states.has(id) ? "NOT_YET" : "NOT_FOUND" });
        if (!live.allowed) return live.allowed === null ? send(202, { code: "NOT_YET" }) : send(403, { code: "REFUSED" });
        res.writeHead(200, { "content-type": "application/octet-stream", "content-length": live.pcm.length, "x-next-frame": live.next, "cache-control": "no-store" });
        return res.end(live.pcm);
      }
      const state = states.get(id);
      const finished = state ? null : await report(id);
      if (Object.hasOwn(SOUNDS, extra ?? "")) {
        if (!finished?.[extra]) return send(404, { code: "NOT_FOUND" });
        const sound = await readFile(path.join(config.dataDir, id, SOUNDS[extra]));
        res.writeHead(200, { "content-type": "audio/wav", "content-length": sound.length, "cache-control": "no-store" });
        return res.end(sound);
      }
      if (extra !== undefined || (!state && !finished)) return send(404, { code: "NOT_FOUND" });
      return send(200, finished ? { id, state: "done", report: forHorizon(finished) } : { id, state });
    } catch (error) {
      log(`request failed: ${error.message}`);
      if (!res.headersSent) send(500, { code: "ERROR" });
    }
  });
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  const port = Number(process.env.PHONE_AGENT_PORT ?? 8090);
  const host = process.env.PHONE_AGENT_HOST ?? "127.0.0.1";
  createPhoneServer({ config: loadConfig(), token: process.env.PHONE_AGENT_TOKEN, log: console.log }).listen(port, host, () => console.log(`phone agent on ${host}:${port}`));
}
