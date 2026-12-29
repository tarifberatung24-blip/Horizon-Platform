import assert from "node:assert/strict";
import { mkdir, mkdtemp, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { afterEach, test } from "vitest";

import { createPhoneServer } from "../server.mjs";

const token = "test-token-that-is-long-enough";
const A = "11111111-1111-4111-8111-111111111111";
const B = "22222222-2222-4222-8222-222222222222";
const job = { number: "100", client: "Мария Тестова", callee: "Jobcenter", task: "Часът да се премести" };
let server;
afterEach(() => server?.close());

async function start(call) {
  const dataDir = await mkdtemp(path.join(os.tmpdir(), "phone-"));
  const config = { allowedNumbers: ["100"], dataDir, tts: (lang) => { if (lang !== "de") throw new Error("no voice"); } };
  server = createPhoneServer({ config, token, call: (j, c, l, id, control) => call({ job: j, id, dataDir, control }) });
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  const url = `http://127.0.0.1:${server.address().port}`;
  return (route, body, auth = `Bearer ${token}`, method = body ? "POST" : "GET") =>
    fetch(url + route, { method, headers: { authorization: auth }, body: body && JSON.stringify(body) });
}
async function finish({ id, dataDir }, recording = "recording.wav") {
  await mkdir(path.join(dataDir, id), { recursive: true });
  await writeFile(path.join(dataDir, id, "recording.wav"), "SOUND");
  await writeFile(path.join(dataDir, id, "report.json"), JSON.stringify({ outcome: "solved", summary: "Готово", offers: [{ date: "2027-01-14", time: "10:30", place: "" }], job: { number: "100" }, recording, transcript: [{ who: "agent", text: "geheim" }] }));
}
const until = async (check) => { for (let i = 0; i < 100; i++) { const v = await check(); if (v) return v; await new Promise((r) => setTimeout(r, 10)); } throw new Error("timeout"); };

test("a job is called once, then its report and recording can be fetched", async () => {
  const calls = [];
  const ask = await start(async (c) => { calls.push(c.job); await finish(c); });
  assert.equal((await ask("/calls", { id: A, ...job })).status, 202);
  await until(async () => (await (await ask(`/calls/${A}`)).json()).state === "done");
  const { report } = await (await ask(`/calls/${A}`)).json();
  assert.equal(report.summary, "Готово");
  assert.equal(report.recording, true);
  assert.equal(report.transcript, undefined);
  assert.equal(await (await ask(`/calls/${A}/recording`)).text(), "SOUND");
  assert.equal((await (await ask("/calls", { id: A, ...job })).json()).state, "done");
  assert.equal(calls.length, 1);
});

test("calls wait for each other and a failed one does not block the line", async () => {
  let release;
  const ask = await start(async (c) => { if (c.id === A) { await new Promise((r) => (release = r)); throw new Error("line down"); } await finish(c, null); });
  await ask("/calls", { id: A, ...job });
  await ask("/calls", { id: B, ...job });
  await until(() => release);
  assert.equal((await (await ask(`/calls/${B}`)).json()).state, "waiting");
  release();
  await until(async () => (await (await ask(`/calls/${B}`)).json()).state === "done");
  assert.equal((await (await ask(`/calls/${A}`)).json()).state, "failed");
  assert.equal((await ask(`/calls/${B}/recording`)).status, 404);
});

test("the user can call it off, and the sound is deleted once Horizon has it", async () => {
  const ask = await start(async (c) => { await until(() => c.control.cancelled); await finish(c); });
  await ask("/calls", { id: A, ...job });
  assert.equal((await ask(`/calls/${A}/cancel`, {})).status, 202);
  await until(async () => (await (await ask(`/calls/${A}`)).json()).state === "done");
  assert.equal((await ask(`/calls/${A}/cancel`, {})).status, 404);
  assert.equal((await ask(`/calls/${A}/recording`)).status, 200);
  assert.equal((await ask(`/calls/${A}/sound`, undefined, undefined, "DELETE")).status, 200);
  assert.equal((await ask(`/calls/${A}/recording`)).status, 404);
  assert.equal((await (await ask(`/calls/${A}`)).json()).report.summary, "Готово");
});

test("a second call goes to the number of the first one with the time the user chose", async () => {
  const calls = [];
  const ask = await start(async (c) => { calls.push(c.job); await finish(c); });
  const confirm = { date: "2027-01-14", time: "10:30", place: "" };
  const { number, ...rest } = job;
  assert.equal((await ask("/calls", { id: B, ...rest, follows: A, confirm })).status, 404);
  assert.equal((await ask("/calls", { id: B, ...rest, follows: "../x", confirm })).status, 404);
  await ask("/calls", { id: A, ...job });
  const state = await until(async () => { const s = await (await ask(`/calls/${A}`)).json(); return s.state === "done" && s; });
  assert.deepEqual(state.report.offers, [confirm]);
  assert.equal((await ask("/calls", { id: B, ...rest, follows: A, confirm })).status, 202);
  await until(() => calls.length === 2);
  assert.equal(calls[1].number, number);
  assert.deepEqual(calls[1].confirm, confirm);
});

test("the user can listen while the talk goes on, once the office agreed", async () => {
  let end;
  let live = { allowed: null };
  const ask = await start(async (c) => { c.control.talk = { live: (from) => ({ ...live, from }) }; await new Promise((r) => (end = r)); await finish(c); });
  assert.equal((await ask(`/calls/${A}/live`)).status, 404);
  await ask("/calls", { id: A, ...job });
  await until(() => end);
  assert.equal((await ask(`/calls/${A}/live`)).status, 202);
  live = { allowed: false };
  assert.equal((await ask(`/calls/${A}/live`)).status, 403);
  live = { allowed: true, next: 7, pcm: Buffer.from("PCM!") };
  const heard = await ask(`/calls/${A}/live?from=3`);
  assert.equal(heard.headers.get("x-next-frame"), "7");
  assert.equal(await heard.text(), "PCM!");
  assert.equal((await ask(`/calls/${A}/live`, undefined, "Bearer wrong")).status, 401);
  end();
});

test("refuses a wrong token, other numbers, missing voices and unknown calls", async () => {
  const ask = await start(async () => assert.fail("must not call"));
  assert.equal((await ask(`/calls/${A}`, undefined, "Bearer wrong")).status, 401);
  assert.equal((await ask("/calls", { id: A, ...job, number: "+49301234567" })).status, 403);
  assert.equal((await ask("/calls", { id: A, ...job, callLanguage: "ru" })).status, 400);
  assert.equal((await ask("/calls", { id: "../../etc", ...job })).status, 400);
  assert.equal((await ask(`/calls/${A}`)).status, 404);
  assert.throws(() => createPhoneServer({ config: {}, token: "short" }));
});
