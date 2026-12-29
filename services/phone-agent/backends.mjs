// The three services the agent needs. All are plain HTTP, so they can run anywhere (own server or OVH AI Endpoints).
import { sayGerman } from "./german.mjs";
import { RATE, pcmToWav, resampler, trimSilence, trimSilenceLive, wavTo8k } from "./audio.mjs";

const auth = (key) => (key ? { authorization: `Bearer ${key}` } : {});

async function ok(res, what) {
  if (res.ok) return res;
  throw new Error(`${what}: HTTP ${res.status} ${(await res.text()).slice(0, 200)}`);
}

/** Speech to text over the OpenAI-compatible transcription call. */
export function createStt({ url, key, model, extra = {} }) {
  return async (pcm, lang, signal) => {
    const form = new FormData();
    form.set("file", new Blob([pcmToWav(pcm, RATE)], { type: "audio/wav" }), "speech.wav");
    if (model) form.set("model", model);
    form.set("language", lang);
    form.set("response_format", "json");
    form.set("temperature", "0");
    for (const [k, v] of Object.entries(extra)) form.set(k, String(v));
    const res = await ok(await fetch(`${url}/audio/transcriptions`, { method: "POST", headers: auth(key), body: form, signal }), "speech recognition");
    return (await res.json()).text ?? "";
  };
}

/**
 * Text to speech. kind "piper": piper.http_server. kind "ovh": OVH AI Endpoints voices.
 * kind "zonos": zonos3-server, the most natural voice; it sends the sound while it is made.
 */
export function createTts({ kind, url, key, voice, lang, languageCode, bufferMs, rate = RATE }) {
  if (kind === "zonos") return zonos({ url, key, voice, lang, bufferMs, rate });
  return async (text, signal) => {
    const [target, body] =
      kind === "ovh"
        ? [`${url}/api/v1/tts/text_to_audio`, { encoding: 1, language_code: languageCode, sample_rate_hz: 16000, voice_name: voice, text }]
        : [`${url}/synthesize`, { text, ...(voice ? { voice } : {}) }];
    const res = await ok(
      await fetch(target, { method: "POST", headers: { "content-type": "application/json", ...auth(key) }, body: JSON.stringify(body), signal }),
      "speech synthesis",
    );
    const pcm = wavTo8k(Buffer.from(await res.arrayBuffer()), rate);
    return rate === RATE ? trimSilence(pcm) : pcm;
  };
}

/** Languages the voice server names differently from us. */
const ZONOS_LANGUAGES = { en: "en_us", fr: "fr_fr", pt: "pt_br", zh: "cmn" };

/** This voice sometimes goes on babbling after the words, above all after very short sentences. */
const SHORT_TEXT = 40;
const longestMs = (text) => (text.length < SHORT_TEXT ? 700 + text.length * 110 : 2000 + text.length * 160);

/** `voice` is the id the server lists under /v2/speakers. `stream()` gives the sound while it is made. */
function zonos({ url, key, voice, lang, bufferMs = 300, rate }) {
  // Without a language the server reads numbers, dates and amounts in English.
  if (!lang) throw new Error("the zonos voice needs a language");
  const language = ZONOS_LANGUAGES[lang] ?? lang;
  const spoken = (written) => (lang === "de" ? sayGerman(written) : written);
  async function* sound(text, signal) {
    const res = await ok(
      await fetch(`${url}/v2/generate`, {
        method: "POST",
        headers: { "content-type": "application/json", ...auth(key) },
        body: JSON.stringify({ text, language, stream: true, speaker_embedding_id: voice, speaker_mode: "embedding" }),
        signal,
      }),
      "speech synthesis",
    );
    const convert = resampler(44_100, rate);
    let rest = Buffer.alloc(0);
    for await (const chunk of res.body) {
      rest = Buffer.concat([rest, chunk]);
      const samples = new Float32Array(rest.length >> 2);
      for (let i = 0; i < samples.length; i++) samples[i] = rest.readFloatLE(i * 4) * 32767;
      rest = rest.subarray(samples.length * 4);
      yield convert(samples);
    }
    yield convert();
  }
  /** Ends the sound where the sentence must be over. Returns whether it ended by itself. */
  async function* limited(text, signal) {
    let left = Math.round((longestMs(text) * rate) / 1000) * 2;
    for await (const piece of rate === RATE ? trimSilenceLive(sound(text, signal)) : sound(text, signal)) {
      yield piece.subarray(0, left);
      left -= piece.length;
      if (left < 0) return false;
    }
    return true;
  }
  async function* stream(written, signal) {
    const text = spoken(written);
    if (text.length >= SHORT_TEXT) return yield* limited(text, signal);
    // A short sentence is made in a moment: listen to its length first and make it again if it babbles.
    let pcm;
    for (let attempt = 0; attempt < 3; attempt++) {
      const pieces = [];
      const pieceByPiece = limited(text, signal);
      let step = await pieceByPiece.next();
      for (; !step.done; step = await pieceByPiece.next()) pieces.push(step.value);
      pcm = Buffer.concat(pieces);
      if (step.value && pcm.length) break;
    }
    yield pcm;
  }
  const whole = async (text, signal) => {
    const parts = [];
    for await (const piece of stream(text, signal)) parts.push(piece);
    return Buffer.concat(parts);
  };
  return Object.assign(whole, { stream, bufferMs });
}

/** Without some chance in the choice of words this kind of model can think in circles until its tokens are used up. */
const THINK = (effort) => ({ reasoning_effort: effort, temperature: 0.6, top_p: 0.95 });

/** Chat model over the OpenAI-compatible call: stream() for talking, json() for the plan, consent and report. */
export function createLlm({ url, key, model, extra = {}, thinking = "low" }) {
  const post = async (body, signal, think) =>
    ok(
      await fetch(`${url}/chat/completions`, {
        method: "POST",
        headers: { "content-type": "application/json", ...auth(key) },
        body: JSON.stringify({ model, ...extra, ...body, ...(think && THINK(thinking)) }),
        signal,
      }),
      "language model",
    );
  return {
    async *stream(messages, signal) {
      const res = await post({ messages, stream: true, temperature: 0.3, max_tokens: 220 }, signal);
      const decoder = new TextDecoder();
      let rest = "";
      for await (const chunk of res.body) {
        rest += decoder.decode(chunk, { stream: true });
        const lines = rest.split("\n");
        rest = lines.pop();
        for (const line of lines) {
          if (!line.startsWith("data:")) continue;
          const data = line.slice(5).trim();
          if (data === "[DONE]") return;
          const piece = JSON.parse(data).choices?.[0]?.delta?.content;
          if (piece) yield piece;
        }
      }
    },
    /**
     * `problem` returns why a well-formed answer is still wrong; the model then gets one more try.
     * `think`: after the call nobody waits on the line, so the model may reason first.
     */
    async json(messages, schema, name, { signal = AbortSignal.timeout(180_000), maxTokens = 1200, think = false, problem: check = () => null } = {}) {
      let problem;
      for (let attempt = 0; attempt < 2; attempt++) {
        const res = await post(
          { messages: problem ? [...messages, { role: "user", content: `Noch einmal, der letzte Versuch war falsch: ${problem}` }] : messages, temperature: 0, max_tokens: maxTokens, response_format: { type: "json_schema", json_schema: { name, strict: true, schema } } },
          signal,
          think,
        );
        const reply = await res.json();
        const text = reply.choices?.[0]?.message?.content?.split("</think>").at(-1) ?? "";
        try {
          const value = JSON.parse(text.slice(text.indexOf("{"), text.lastIndexOf("}") + 1));
          const missing = schema.required.filter((k) => !(k in value));
          problem = missing.length ? `missing ${missing.join(", ")}` : check(value);
          if (!problem || (!missing.length && attempt)) return value; // a flawed report is better than none
        } catch (error) {
          problem = `${error.message} (ended by ${reply.choices?.[0]?.finish_reason} after ${reply.usage?.completion_tokens} tokens)`;
        }
      }
      throw new Error(`language model returned no valid ${name}: ${problem}`);
    },
  };
}
