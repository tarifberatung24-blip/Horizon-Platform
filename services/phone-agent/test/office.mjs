// The other end of the test line: an invented office that talks, interrupts, pauses and asks to wait.
// It hears only what comes through the phone line, like a person would.
import net from "node:net";
import { writeFile } from "node:fs/promises";

import { FRAME_BYTES, FRAME_MS, pcmToWav, rms, toFrames } from "../audio.mjs";
import { PhoneLine } from "../audiosocket.mjs";

const AGENT_DONE_MS = 1600;

/**
 * steps: { say }                          after the agent has finished talking
 *        { say, interruptAfterMs }        into the agent's sentence
 *        { say, thinkMs, more }           pauses in the middle of its own sentence
 *        { say, workMs, more }            asks to wait, is away, then comes back
 *        { hangup: true }
 */
export function startOffice({ port, steps, tts, wavPath, log = () => {} }) {
  const results = { answerDelaysMs: [], interruptStopsMs: [], spokeIntoPause: 0, agentTalkedWhileWaitingMs: 0 };
  let resolveDone;
  const done = new Promise((resolve) => (resolveDone = resolve));

  const server = net.createServer(async (socket) => {
    let queue = [];
    let ownSpeechEnd = 0;
    let agentLoudAt = 0;
    let agentStartedAt = 0;
    let agentLoudFrames = 0;
    let elapsed = 0;
    const left = [];
    const right = [];
    const quiet = () => performance.now() - agentLoudAt;
    const line = new PhoneLine(socket, {
      onId: () => {},
      onFrame: (frame) => {
        elapsed += FRAME_MS;
        right.push(frame);
        if (rms(frame) > 250) {
          const now = performance.now();
          if (now - agentLoudAt > AGENT_DONE_MS) agentLoudFrames = 0;
          if (++agentLoudFrames === 1) {
            agentStartedAt = now;
            if (ownSpeechEnd) results.answerDelaysMs.push(Math.round(now - ownSpeechEnd));
            ownSpeechEnd = 0;
          }
          agentLoudAt = now;
        }
      },
      nextFrame: () => {
        const frame = queue.shift() ?? null;
        left[right.length] = frame;
        if (frame && !queue.length) ownSpeechEnd = performance.now();
        return frame;
      },
      onClose: async () => {
        server.close();
        const silence = Buffer.alloc(FRAME_BYTES);
        const stereo = Buffer.alloc(right.length * FRAME_BYTES * 2);
        right.forEach((r, f) => {
          const l = left[f] ?? silence;
          for (let i = 0; i < FRAME_BYTES; i += 2) {
            stereo.writeInt16LE(l.readInt16LE(i), (f * FRAME_BYTES + i) * 2);
            stereo.writeInt16LE(r.readInt16LE(i), (f * FRAME_BYTES + i) * 2 + 2);
          }
        });
        await writeFile(wavPath, pcmToWav(stereo, 8000, 2));
        resolveDone({ ...results, seconds: Math.round(elapsed / 1000) });
      },
    });

    const until = async (test, ms = 90_000) => {
      const limit = performance.now() + ms;
      while (!line.closed && !test() && performance.now() < limit) await new Promise((r) => setTimeout(r, 10));
    };
    const say = async (text) => {
      const frames = toFrames(await tts(text));
      log("office", text);
      queue.push(...frames);
      await until(() => !queue.length);
    };
    const agentDone = () => until(() => agentStartedAt && agentLoudFrames > 5 && quiet() > AGENT_DONE_MS && !ownSpeechEnd);

    for (const [i, step] of steps.entries()) {
      if (line.closed) return;
      if (step.interruptAfterMs) {
        const pcm = toFrames(await tts(step.say));
        await until(() => !ownSpeechEnd && agentLoudFrames && quiet() < 100 && performance.now() - agentStartedAt > step.interruptAfterMs);
        const began = performance.now();
        log("office", `(interrupts) ${step.say}`);
        queue.push(...pcm);
        await until(() => quiet() > 300 || !queue.length, 5000);
        results.interruptStopsMs.push(quiet() > 300 ? Math.round(agentLoudAt - began) : null);
        await until(() => !queue.length);
        if (step.backchannel) ownSpeechEnd = 0; // nobody owes an answer to "mhm"
        continue;
      }
      if (i > 0) await agentDone();
      if (step.hangup || line.closed) break;
      await say(step.say);
      if (step.thinkMs) {
        ownSpeechEnd = 0;
        const from = performance.now();
        await until(() => performance.now() - from > step.thinkMs);
        if (agentLoudAt > from) results.spokeIntoPause++;
        await say(step.more);
      }
      if (step.workMs) {
        await agentDone();
        const from = performance.now();
        await until(() => performance.now() - from > step.workMs);
        results.agentTalkedWhileWaitingMs += Math.max(0, Math.round(agentLoudAt - from));
        await say(step.more);
      }
    }
    await until(() => line.closed, 40_000);
    line.hangup();
  });
  server.listen(port, "127.0.0.1");
  return done;
}
