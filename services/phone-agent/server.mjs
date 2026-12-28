#!/usr/bin/env node
// The door for Horizon: takes a call job, makes the calls one after another, hands out the report.
// POST /calls {id, number, client, callee, task, ...}  ·  GET /calls/<id>  ·  GET /calls/<id>/recording
import { createHash, timingSafeEqual } from "node:crypto";
import { readFile } from "node:fs/promises";
import http from "node:http";
import path from "node:path";
import { pathToFileURL } from "node:url";

import { checkJob, runCall } from "./agent.mjs";
import { loadConfig } from "./config.mjs";

const ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const FIELDS = ["number", "client", "callee", "task", "context", "callLanguage", "reportLanguage"];
const MAX_BODY = 64_000;
const MAX_WAITING = 20;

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
const forHorizon = ({ outcome, ended, seconds, startedAt, recordingAllowed, recording, summary, clarified, open, appointment }) => ({
  outcome, ended, seconds, startedAt, recordingAllowed, recording: Boolean(recording), summary, clarified, open, appointment,
});

export function createPhoneServer({ config, token, call = runCall, log = () => {} }) {
  if (!token || token.length < 24) throw new Error("PHONE_AGENT_TOKEN is missing or shorter than 24 characters");
  const expected = digest(`Bearer ${token}`);
  const states = new Map(); // id -> "waiting" | "calling" | "failed"; a finished call is its report on disk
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
      job = checkJob(Object.fromEntries(FIELDS.filter((f) => input[f] !== undefined).map((f) => [f, input[f]])), config.allowedNumbers);
      config.tts(job.callLanguage);
    } catch (error) {
      return [error.code === "NUMBER_NOT_ALLOWED" ? 403 : 400, { code: error.code ?? "INVALID_JOB" }];
    }
    if (states.has(id)) return [200, { id, state: states.get(id) }];
    if ([...states.values()].filter((s) => s === "waiting").length >= MAX_WAITING) return [503, { code: "BUSY" }];
    states.set(id, "waiting");
    line = line.then(async () => {
      states.set(id, "calling");
      try {
        await call(job, config, () => {}, id);
        states.delete(id);
        log(`call ${id} finished`);
      } catch (error) {
        states.set(id, "failed");
        log(`call ${id} failed: ${error.message}`);
      }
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
      const [, root, id, extra, more] = new URL(req.url, "http://phone").pathname.split("/");
      if (root !== "calls" || more !== undefined) return send(404, { code: "NOT_FOUND" });
      if (req.method === "POST" && id === undefined) return send(...(await accept(req)));
      if (req.method !== "GET" || !ID.test(id ?? "")) return send(404, { code: "NOT_FOUND" });
      const state = states.get(id);
      const finished = state ? null : await report(id);
      if (extra === "recording") {
        if (!finished?.recording) return send(404, { code: "NOT_FOUND" });
        const sound = await readFile(path.join(config.dataDir, id, "recording.wav"));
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
