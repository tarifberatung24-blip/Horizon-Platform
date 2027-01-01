// The live conversation: listens while it talks, stops when interrupted, waits for unfinished sentences.
import { FRAME_BYTES, FRAME_MS, dtmf, mix, toFrames } from "./audio.mjs";
import { withoutGuessedYear } from "./german.mjs";
import { forCall, language } from "./languages.mjs";
import { CONSENT_SCHEMA, callPrompt, consentPrompt, notTheClientPrompt } from "./prompts.mjs";
import { SpeechDetector, cleanTranscript, endsWithGoodbye, heardPart, isBackchannel, isBareGoodbye, isGoodbye, isHoldRequest, patienceMs, saysGoodbye, speaksAsDebtor } from "./turns.mjs";

const QUICK_PAUSE_MS = 400; // pause after which we already transcribe, to answer without delay
const SHORT_SOUND_MS = 600; // "mhm" while we talk: decided sooner, so that we go on without a gap
const SHORT_SOUND_PAUSE_MS = 240;
const FAREWELL_WAIT_MS = 4000; // after our goodbye the other side gets this long for theirs
const HANG_UP_MS = 1500;
const GREETING_WAIT_MS = 4000;
const SILENCE_MS = 9000;
const HOLD_SILENCE_MS = 120_000;
const FRAMES_PER_LETTER = 3.5; // how long a sentence will be, while the voice is still making it
const SILENCE = Buffer.alloc(FRAME_BYTES);
const BREATH_FRAMES = 8; // silence after each sentence
const CLOSING_MS = 15_000; // the longest a last sentence may take once the call has to end
const LIVE_START_FRAMES = 50; // a new listener starts this close to now
const LIVE_MAX_FRAMES = 500; // and one who was away misses the rest
const MAX_UTTERANCE_MS = 45_000;
export const RECORDING_WORDS = /mithör|mitzuhör|zuhör|слуша|przysłuch|ascult|listen|aufnahme|aufnehm|aufgenommen|aufzeichn|mitschn|запис|запиш|nagr|înregistr|record/iu;

export class Conversation {
  constructor({ job, plan, stt, tts, llm, maxCallMs = 15 * 60_000, log = () => {} }) {
    Object.assign(this, { job, plan, stt, tts, llm, log });
    this.lang = language(job.callLanguage);
    this.system = { role: "system", content: callPrompt(job, plan) };
    this.transcript = [];
    this.metrics = { answerDelaysMs: [], interruptStopsMs: [], interruptions: 0, backchannels: 0 };
    this.detector = new SpeechDetector();
    this.queue = []; // sentences waiting to be spoken: {text, frames, pos}; `open` while the voice is still making it
    this.paused = false;
    this.ending = false;
    this.theyLeft = false; // the other side has said goodbye
    this.quietMs = 0; // nobody has spoken for this long
    this.holding = false;
    this.nudges = 0;
    this.turn = 0;
    this.consent = "unknown";
    // On whose behalf, that it is an AI, may it record: sentences the other side has not heard to the end yet.
    this.intro = sentences(this.lang.opening(job.client));
    this.tracks = { in: [], out: [] };
    this.elapsedMs = 0;
    this.maxCallMs = maxCallMs;
    this.done = new Promise((resolve) => (this.finish = resolve));
    // Rewrites of debtor sentences run beside the talk: a slow model must not stall the turn-taking.
    this.rewrites = new Map(); // sentence -> { turn, promise }
  }

  get introduced() {
    return this.intro.length === 0;
  }

  get talking() {
    return !this.paused && this.queue.length > 0;
  }

  // ---- sound out -------------------------------------------------------

  nextFrame() {
    const item = this.talking ? this.queue[0] : null;
    if (!item) return null;
    if (item.open && item.pos >= item.frames.length) return SILENCE; // the voice is a moment behind
    if (item.pos === 0 && item.answers) {
      this.metrics.answerDelaysMs.push(Math.round(performance.now() - item.answers));
      item.answers = 0;
    }
    const frame = item.frames[item.pos++];
    if (item.pos >= item.frames.length && !item.open) {
      this.queue.shift();
      this.remember("agent", item.text);
      this.heardIntro(item.text);
      this.quietMs = 0;
    }
    if (this.consent === "yes") this.tracks.out[this.tracks.in.length] = frame;
    return frame;
  }

  async speak(sentence, { turn = this.turn, signal, answers = 0 } = {}) {
    const text = this.lang.goodbye && isBareGoodbye(sentence) ? this.lang.goodbye : sentence;
    const item = { text, frames: [], pos: 0, answers, open: true };
    const start = () => this.queue.includes(item) || this.queue.push(item);
    try {
      for await (const pcm of this.tts.stream ? this.tts.stream(text, signal) : [await this.tts(text, signal)]) {
        if (turn !== this.turn) return;
        if (pcm.length) item.frames.push(...toFrames(pcm));
        if (item.frames.length * FRAME_MS > (this.tts.bufferMs ?? Infinity)) start();
      }
      if (turn === this.turn && item.frames.length) start();
    } finally {
      // A short breath between sentences sounds natural and leaves room to interrupt.
      item.frames.push(...Array(BREATH_FRAMES).fill(SILENCE));
      item.open = false;
    }
  }

  /** A sentence of the introduction was spoken to the end. The last one asks for the recording: only what follows can be a "yes". */
  heardIntro(text) {
    if (this.intro[0] !== text) return;
    this.intro.shift();
    if (this.introduced) this.askedAt = this.transcript.length - 1;
  }

  /** `cutFrom`: the whole sentence, when only the start of it was heard. */
  remember(who, text, cutFrom) {
    if (!text) return;
    const last = this.transcript.at(-1);
    const whole = cutFrom ?? text;
    if (last?.who === who) Object.assign(last, { text: `${last.text} ${text}`, whole: `${last.whole} ${whole}` });
    else this.transcript.push({ who, text, whole, atMs: this.elapsedMs });
    if (cutFrom) this.transcript.at(-1).heard = text;
    this.log(who, text);
  }

  // ---- sound in --------------------------------------------------------

  hear(frame) {
    this.elapsedMs += FRAME_MS;
    if (this.consent === "yes") this.tracks.in.push(frame);
    if (this.closing) {
      // The call has to end: whatever they say now, it is not taken up again.
      if (this.elapsedMs - this.closing > CLOSING_MS) this.finish(this.cancelled ? "cancelled" : "completed");
      else if (!this.talking && !this.answering) this.tickEnding();
      return;
    }
    const event = this.detector.push(frame, { agentTalking: this.talking });

    if (event === "start") {
      this.quietMs = 0;
      this.nudges = 0;
      this.cancelTranscription();
      if (this.talking) {
        this.paused = true;
        this.interrupted = true;
        this.metrics.interruptions++;
        this.metrics.interruptStopsMs.push(this.detector.interruptMs);
        this.log("event", "interrupted: stopped talking");
      } else if (this.answering) {
        // They went on before we answered: it was one thought, so listen to all of it.
        this.stopAnswer();
        this.withdrawn = true;
        this.log("event", "caller continued: answer withdrawn");
      }
    }

    if (this.detector.speaking) {
      const silence = this.detector.silenceMs;
      if (event === "speech" && this.pending) this.cancelTranscription();
      const short = this.interrupted && this.detector.loudMs < SHORT_SOUND_MS;
      if (silence >= (short ? SHORT_SOUND_PAUSE_MS : QUICK_PAUSE_MS) && !this.pending) this.transcribe();
      if (short && this.pending?.text && isBackchannel(this.pending.text, this.detector.loudMs)) this.endOfTurn();
      else if (this.pending?.text !== undefined && silence >= patienceMs(this.pending.text)) this.endOfTurn();
      else if (this.detector.audio.length * FRAME_MS > MAX_UTTERANCE_MS && this.pending?.text !== undefined) this.endOfTurn();
      return;
    }
    if (this.talking || this.answering || this.ending) {
      if (this.ending && !this.talking && !this.answering) this.tickEnding();
      return;
    }
    this.tickSilence();
  }

  tickSilence() {
    this.quietMs += FRAME_MS;
    if (!this.started) {
      if (this.quietMs >= GREETING_WAIT_MS) this.open();
      return;
    }
    if (this.elapsedMs > this.maxCallMs) return this.closeForGood();
    if (this.quietMs < (this.holding ? HOLD_SILENCE_MS : SILENCE_MS)) return;
    this.quietMs = 0;
    this.holding = false;
    if (++this.nudges > 2) return this.closeWith(this.lang.giveUp);
    if (!this.introduced) return this.open();
    this.say(this.lang.stillThere);
  }

  tickEnding() {
    this.quietMs += FRAME_MS;
    const wait = this.theyLeft || this.closing ? HANG_UP_MS : FAREWELL_WAIT_MS;
    if (this.quietMs >= wait) this.finish(this.cancelled ? "cancelled" : "completed");
  }

  transcribe() {
    const pending = { controller: new AbortController(), endedAt: performance.now() - this.detector.silenceMs };
    this.pending = pending;
    this.stt(this.detector.peek(), this.job.callLanguage, pending.controller.signal)
      .then((text) => (pending.text = cleanTranscript(text)))
      .catch((error) => {
        if (pending.controller.signal.aborted) return;
        this.log("error", error.message);
        pending.text = "";
        pending.failed = true;
      });
  }

  cancelTranscription() {
    this.pending?.controller.abort();
    this.pending = null;
  }

  endOfTurn() {
    const { text, endedAt, failed } = this.pending;
    const seconds = (this.detector.take().length / FRAME_BYTES) * (FRAME_MS / 1000);
    this.pending = null;
    this.quietMs = 0;

    if (this.interrupted && (!text || isBackchannel(text, this.detector.loudMs))) {
      // "Mhm" or a noise: they are listening, so finish the sentence.
      this.interrupted = false;
      this.paused = false;
      if (text) {
        this.metrics.backchannels++;
        this.log("event", `backchannel "${text}": went on talking`);
      }
      return;
    }
    if (this.interrupted) {
      const cut = this.queue[0];
      if (cut && !cut.open && cut.pos >= cut.frames.length - BREATH_FRAMES) {
        this.remember("agent", cut.text);
        this.heardIntro(cut.text);
      } else if (cut) this.remember("agent", heardPart(cut.text, cut.pos / Math.max(cut.frames.length, cut.open ? cut.text.length * FRAMES_PER_LETTER : 1)), cut.text);
      this.stopAnswer();
    }
    this.interrupted = false;
    this.paused = false;

    const withdrawn = this.withdrawn;
    this.withdrawn = false;
    if (!text) {
      if (withdrawn && this.started) return this.introduced ? this.answer(endedAt) : this.open(endedAt); // it was only a noise
      if (failed || seconds > 1.5) this.say(this.lang.repeat);
      return;
    }
    const last = this.transcript.at(-1);
    const weLeft = last?.who === "agent" && isGoodbye(last.whole);
    this.theyLeft = saysGoodbye(text);
    this.remember("them", text);
    this.checkConsent(text);
    // Both have said goodbye: nothing more to say.
    if (weLeft && endsWithGoodbye(text)) {
      this.ending = true;
      return;
    }
    if (!this.started) return this.open(endedAt);
    if (isHoldRequest(text)) {
      this.holding = true;
      return this.say(this.lang.waiting, endedAt);
    }
    this.holding = false;
    this.ending = false;
    // Interrupted before the introduction was complete: finish it first. No question and no recording without it.
    if (!this.introduced) return this.open(endedAt);
    this.answer(endedAt, saysGoodbye(text));
  }

  // ---- what to say -----------------------------------------------------

  open(answers = 0) {
    this.started = true;
    this.say(this.intro.join(" "), answers);
  }

  say(text, answers = 0) {
    const turn = ++this.turn;
    this.answering = new AbortController();
    const { signal } = this.answering;
    const speakAll = async () => {
      let first = answers;
      for (const sentence of sentences(text)) {
        await this.speak(sentence, { turn, signal, answers: first });
        first = 0;
      }
    };
    return speakAll()
      .catch((error) => this.log("error", error.message))
      .finally(() => turn === this.turn && (this.answering = null));
  }

  async closeWith(text) {
    this.ending = true;
    await this.say(text);
  }

  closeForGood() {
    this.closing = this.elapsedMs || 1;
    this.quietMs = 0;
    return this.closeWith(this.lang.timeUp);
  }

  stopAnswer() {
    this.turn++;
    this.answering?.abort();
    this.answering = null;
    this.queue = [];
  }

  /** Where a date with its year can come from: the task, the plan and the other side. */
  knownDates() {
    const heard = this.transcript.filter((t) => t.who === "them").map((t) => t.text);
    return [this.job.task, this.job.context, this.plan.goal, ...this.plan.questions, ...this.plan.constraints, ...this.plan.facts, ...heard].join("\n");
  }

  /** The agent must never take on a debt: such a sentence is put another way before it is spoken. */
  async forTheClient(sentence, signal) {
    let better = "";
    for await (const piece of this.llm.stream(notTheClientPrompt(this.job, sentence), signal)) better += piece;
    better = better.replace(/\[[^\]]*\]/g, " ").replace(/\s+/g, " ").trim();
    this.log("event", `not spoken: "${sentence}"`);
    return better && !speaksAsDebtor(better) ? better : `Welche Ratenzahlung wäre für ${this.job.client} möglich?`;
  }

  /**
   * Starts the rewrite beside the talk and returns a promise for the spoken sentence.
   * Only the newest rewrite counts: when a newer one starts, the older result is dropped and never overtakes the talk.
   * A slow model delays nothing; an error or timeout falls back to the safe question, and the talk goes on.
   */
  rewriteDebtor(sentence, turn, signal) {
    const promise = this.forTheClient(sentence, signal)
      .catch((error) => {
        this.log("error", `debtor rewrite failed, said the safe question: ${error.message}`);
        return `Welche Ratenzahlung wäre für ${this.job.client} möglich?`;
      })
      .then((better) => {
        // A newer rewrite has started meanwhile: its result is the one that counts.
        if (this.rewrites.get(sentence)?.turn !== turn || this.rewrites.get(sentence)?.promise !== promise) {
          this.log("event", `rewrite of "${sentence}" arrived after a newer one: dropped`);
          return null;
        }
        return better;
      })
      .finally(() => {
        if (this.rewrites.get(sentence)?.promise === promise) this.rewrites.delete(sentence);
      });
    this.rewrites.set(sentence, { turn, promise });
    return promise;
  }

  async answer(endedAt, farewell = false) {
    const turn = ++this.turn;
    const controller = new AbortController();
    this.answering = controller;
    const { signal } = controller;
    const messages = [this.system, ...toMessages(this.transcript)];
    let answers = endedAt;
    let spoke = false;
    let confirming = false; // this answer repeats a number or asks something: the other side must be able to answer
    let said = "";
    let buffer = "";

    const handle = async (raw) => {
      for (const [, keys] of raw.matchAll(/\[TASTE\s+([\d*#]+)\]/gi)) {
        if (turn !== this.turn) return;
        this.queue.push({ text: `[Taste ${keys}]`, frames: toFrames(dtmf(keys)), pos: 0, answers: 0 });
        spoke = true;
      }
      if (/\[WARTEN\]/i.test(raw)) {
        this.holding = true;
        spoke = true;
      }
      const tooEarly = confirming && !farewell;
      if (/\[ENDE\]/i.test(raw) && !tooEarly && turn === this.turn) this.ending = true;
      const plain = raw.replace(/\[[^\]]*\]/g, " ").replace(/[*_#`]/g, "").replace(/\s+/g, " ").trim();
      const spoken = forCall(plain, this.job.callLanguage);
      let text = this.job.callLanguage === "de" ? withoutGuessedYear(spoken, this.knownDates()) : spoken;
      if (!/[\p{L}\d]/u.test(text)) return;
      if (tooEarly && isGoodbye(text)) return;
      if (this.job.callLanguage === "de" && speaksAsDebtor(text)) {
        // The rewrite runs beside the talk: the turn-taking goes on while the model works.
        const rewrite = this.rewriteDebtor(text, turn, signal);
        const better = await rewrite;
        // The result is applied when it is ready, without breaking the order of the conversation.
        if (turn !== this.turn || this.ending || this.closing || better === null) {
          this.log("event", `rewrite of "${text}" arrived after the talk moved on: not spoken`);
          return;
        }
        text = better;
      }
      confirming ||= /[\d?]/.test(text);
      if (isGoodbye(text) && turn === this.turn) this.ending = true;
      await this.speak(text, { turn, signal, answers });
      answers = 0;
      spoke = true;
    };

    try {
      const read = async (prompt) => {
        for await (const piece of this.llm.stream(prompt, signal)) {
          buffer += piece;
          for (;;) {
            const cut = sentenceEnd(buffer);
            if (cut < 0) break;
            const sentence = buffer.slice(0, cut);
            buffer = buffer.slice(cut);
            said += sentence;
            await handle(sentence);
          }
        }
      };
      await read(messages);
      const incomplete = () => isBrokenOff(buffer) || !`${said}${buffer}`.trim();
      for (let again = 0; again < 2 && incomplete() && turn === this.turn; again++) {
        // Models sometimes stop in the middle of a sentence or say nothing. Half a deadline is worse than a short pause.
        // The broken piece is never shown to the model: it would copy it.
        this.log("event", `answer broke off at "${buffer.trim()}": asked again`);
        buffer = "";
        await read(said.trim() ? [...messages, { role: "assistant", content: said.trim() }, { role: "user", content: "(Sag noch den letzten Satz, vollständig.)" }] : withNote(messages, "(Antworte in ganzen Sätzen.)"));
      }
      if (buffer.trim() && !isBrokenOff(buffer)) await handle(buffer);
      // They said goodbye and we have nothing more to ask: hang up after our answer.
      if (farewell && turn === this.turn && !`${said}${buffer}`.includes("?")) this.ending = true;
      if (turn === this.turn && !spoke && !this.ending) throw new Error("empty answer");
      this.failures = 0;
    } catch (error) {
      if (turn !== this.turn || signal.aborted) return;
      this.log("error", error.message);
      this.failures = (this.failures ?? 0) + 1;
      if (this.failures > 2) return this.closeWith(this.lang.trouble);
      return this.say(this.lang.repeat);
    } finally {
      if (turn === this.turn) {
        this.answering = null;
        this.quietMs = 0;
      }
    }
  }

  // ---- recording -------------------------------------------------------

  checkConsent(text) {
    if (!this.introduced) return;
    const settled = this.consent === "yes" || this.consent === "no";
    if (settled && !RECORDING_WORDS.test(text)) return;
    const snapshot = this.transcript.slice(this.askedAt).map((t) => ({ ...t }));
    // One after the other: a later "no" must never be overtaken by an earlier "yes".
    this.consentCheck = (this.consentCheck ?? Promise.resolve())
      .then(() => this.llm.json(consentPrompt(snapshot), CONSENT_SCHEMA, "consent"))
      .then(({ recording }) => {
        if (recording === "unclear" || recording === this.consent) return;
        this.consent = recording;
        if (recording !== "yes") this.tracks = { in: [], out: [] };
        this.log("event", recording === "yes" ? "recording allowed: started" : "recording refused: nothing is kept");
      })
      .catch((error) => this.log("error", `consent check failed, not recording: ${error.message}`));
  }

  /** The recording, or null. Only holds sound from after the "yes". */
  recording() {
    if (this.consent !== "yes" || !this.tracks.in.length) return null;
    const out = Array.from({ length: this.tracks.in.length }, (_, i) => this.tracks.out[i] ?? SILENCE);
    return mix(Buffer.concat(this.tracks.in), Buffer.concat(out));
  }

  /**
   * The talk while it goes on, for the client who listens: sound since frame `from`, or only the latest for a new listener.
   * The same "yes" as for the recording is needed; after a "no" there is nothing here any more.
   */
  live(from) {
    if (this.consent !== "yes") return { allowed: this.consent === "no" ? false : null };
    const end = this.tracks.in.length;
    const start = Number.isInteger(from) && from >= 0 && from <= end ? Math.max(from, end - LIVE_MAX_FRAMES) : Math.max(0, end - LIVE_START_FRAMES);
    const out = Array.from({ length: end - start }, (_, i) => this.tracks.out[start + i] ?? SILENCE);
    return { allowed: true, next: end, pcm: mix(Buffer.concat(this.tracks.in.slice(start, end)), Buffer.concat(out)) };
  }

  /** The user called it off: say so and hang up. */
  cancel() {
    this.cancelTranscription();
    this.stopAnswer();
    this.paused = false;
    this.cancelled = true;
    return this.closeForGood();
  }

  stop() {
    this.cancelTranscription();
    this.stopAnswer();
    this.finish(this.cancelled ? "cancelled" : this.ending ? "completed" : "hung_up");
  }
}

/** Whether an answer stops in the middle of a sentence. */
export const isBrokenOff = (text) => /[\p{L}\d,–-]\s*$/u.test(text.trim());

/** Index after the first complete sentence, or -1. Leaves "14. Januar", "10.30" and "Nr. 5" in one piece. */
export function sentenceEnd(text) {
  const pattern = /[.!?…]["»“)]?\s+(?=\S)/gu;
  for (let m; (m = pattern.exec(text)); ) {
    const before = text.slice(0, m.index + 1);
    if (/(?:\b\d{1,4}|\b(?:Nr|Dr|Str|bzw|ca|z\. ?B|d\. ?h|usw|Tel|Hr|Fr))\.$/i.test(before)) continue;
    if (before.trim().length < 12) continue;
    return m.index + m[0].length;
  }
  return -1;
}

/** The complete sentences of a text. */
function sentences(text) {
  const cut = sentenceEnd(text);
  return cut < 0 ? [text.trim()] : [text.slice(0, cut).trim(), ...sentences(text.slice(cut))];
}

const withNote = (messages, note) => [...messages.slice(0, -1), { ...messages.at(-1), content: `${messages.at(-1).content}\n${note}` }];

/**
 * The model sees its own sentences whole. A cut-off sentence in the history makes it stop in the middle of a word too,
 * so how far it was heard stands with the words that interrupted it.
 */
export function toMessages(transcript) {
  const messages = transcript.map((t, i) => {
    if (t.who === "agent") return { role: "assistant", content: t.whole ?? t.text };
    const heard = transcript[i - 1]?.heard;
    return { role: "user", content: heard ? `(Hat dich unterbrochen. Von deinem letzten Satz war nur zu hören: "${heard}". Antworte zuerst auf das, was jetzt kommt.)\n${t.text}` : t.text };
  });
  // Chat models expect the other side to speak first.
  if (messages[0]?.role === "assistant") messages.unshift({ role: "user", content: "(Verbindung steht)" });
  return messages;
}
