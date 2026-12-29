// 8 kHz, 16-bit, mono PCM helpers. One frame = 20 ms = 320 bytes.
export const RATE = 8000;
export const FRAME_MS = 20;
export const FRAME_BYTES = 320;

export function rms(frame) {
  const samples = frame.length >> 1;
  if (!samples) return 0;
  let sum = 0;
  for (let i = 0; i < samples; i++) {
    const s = frame.readInt16LE(i * 2);
    sum += s * s;
  }
  return Math.sqrt(sum / samples);
}

export function pcmToWav(pcm, rate = RATE, channels = 1) {
  const head = Buffer.alloc(44);
  head.write("RIFF", 0);
  head.writeUInt32LE(36 + pcm.length, 4);
  head.write("WAVEfmt ", 8);
  head.writeUInt32LE(16, 16);
  head.writeUInt16LE(1, 20);
  head.writeUInt16LE(channels, 22);
  head.writeUInt32LE(rate, 24);
  head.writeUInt32LE(rate * channels * 2, 28);
  head.writeUInt16LE(channels * 2, 32);
  head.writeUInt16LE(16, 34);
  head.write("data", 36);
  head.writeUInt32LE(pcm.length, 40);
  return Buffer.concat([head, pcm]);
}

/** Reads a 16-bit PCM WAV. Streaming servers write a bogus data size, so it is clamped. */
export function parseWav(buf) {
  if (buf.toString("latin1", 0, 4) !== "RIFF") throw new Error("not a WAV file");
  let pos = 12;
  let rate = 0;
  let channels = 1;
  while (pos + 8 <= buf.length) {
    const id = buf.toString("latin1", pos, pos + 4);
    const size = buf.readUInt32LE(pos + 4);
    const start = pos + 8;
    if (id === "fmt ") {
      channels = buf.readUInt16LE(start + 2);
      rate = buf.readUInt32LE(start + 4);
      if (buf.readUInt16LE(start + 14) !== 16) throw new Error("only 16-bit WAV is supported");
    }
    if (id === "data") {
      return { rate, channels, pcm: buf.subarray(start, Math.min(buf.length, start + size)) };
    }
    pos = start + size + (size & 1);
  }
  throw new Error("WAV has no data chunk");
}

/** Any-rate WAV to 8 kHz mono (or another rate). */
export function wavTo8k(buf, target = RATE) {
  const { rate, channels, pcm } = parseWav(buf);
  const n = Math.floor(pcm.length / 2 / channels);
  const input = new Float32Array(n);
  for (let i = 0; i < n; i++) input[i] = pcm.readInt16LE(i * 2 * channels);
  if (rate === target) return floatToPcm(input);
  const convert = resampler(rate, target);
  return Buffer.concat([convert(input), convert()]);
}

/**
 * Changes the rate with a windowed-sinc low-pass, so speech does not alias. Call it with each
 * piece of sound (16-bit range) as it arrives, and without arguments for what is left at the end.
 */
export function resampler(rate, target = RATE) {
  const ratio = rate / target;
  const cutoff = Math.min(1, 1 / ratio) * 0.94;
  const half = Math.ceil(16 * Math.max(1, ratio));
  let input = new Float32Array(0);
  let start = 0; // position of input[0] in the whole sound
  let next = 0; // next sample to put out
  return (piece) => {
    if (piece) {
      const drop = Math.max(0, Math.min(input.length, Math.floor(next * ratio) - half - start));
      const joined = new Float32Array(input.length - drop + piece.length);
      joined.set(input.subarray(drop));
      joined.set(piece, input.length - drop);
      input = joined;
      start += drop;
    }
    const end = start + input.length;
    const until = Math.floor(piece ? (end - 1 - half) / ratio : end / ratio);
    const out = new Float32Array(Math.max(0, until - next));
    for (let i = 0; i < out.length; i++) {
      const center = (next + i) * ratio;
      let acc = 0;
      let norm = 0;
      for (let k = Math.max(start, Math.ceil(center - half)); k <= Math.min(end - 1, center + half); k++) {
        const x = k - center;
        const sinc = x === 0 ? 1 : Math.sin(Math.PI * x * cutoff) / (Math.PI * x * cutoff);
        const w = sinc * (0.5 + 0.5 * Math.cos((Math.PI * x) / half));
        acc += input[k - start] * w;
        norm += w;
      }
      out[i] = norm ? acc / norm : 0;
    }
    next += out.length;
    return floatToPcm(out);
  };
}

function floatToPcm(samples) {
  const out = Buffer.alloc(samples.length * 2);
  for (let i = 0; i < samples.length; i++) {
    out.writeInt16LE(Math.max(-32768, Math.min(32767, Math.round(samples[i]))), i * 2);
  }
  return out;
}

export function toFrames(pcm) {
  const frames = [];
  for (let i = 0; i < pcm.length; i += FRAME_BYTES) {
    const frame = Buffer.alloc(FRAME_BYTES);
    pcm.copy(frame, 0, i, Math.min(pcm.length, i + FRAME_BYTES));
    frames.push(frame);
  }
  return frames;
}

/** Drops the silence that speech synthesis puts around a sentence; it would add to every answer. */
export function trimSilence(pcm, keepMs = 40, threshold = 200) {
  const frames = toFrames(pcm);
  const loud = frames.map((f) => rms(f) > threshold);
  const first = loud.indexOf(true);
  if (first < 0) return Buffer.alloc(0);
  const keep = Math.ceil(keepMs / FRAME_MS);
  return Buffer.concat(frames.slice(Math.max(0, first - keep), loud.lastIndexOf(true) + 1 + keep));
}

/** The same for sound that is still arriving: gives whole frames, and a pause only once speech follows it. */
export async function* trimSilenceLive(pieces, keepMs = 40, threshold = 200) {
  const keep = Math.ceil(keepMs / FRAME_MS);
  let rest = Buffer.alloc(0);
  let quiet = [];
  let started = false;
  for await (const piece of pieces) {
    rest = Buffer.concat([rest, piece]);
    const ready = [];
    for (; rest.length >= FRAME_BYTES; rest = rest.subarray(FRAME_BYTES)) {
      const frame = rest.subarray(0, FRAME_BYTES);
      if (rms(frame) <= threshold) {
        quiet.push(frame);
        continue;
      }
      ready.push(...(started ? quiet : quiet.slice(-keep)), frame);
      quiet = [];
      started = true;
    }
    if (ready.length) yield Buffer.concat(ready);
  }
  if (started && quiet.length) yield Buffer.concat(quiet.slice(0, keep));
}

const DTMF = {
  1: [697, 1209], 2: [697, 1336], 3: [697, 1477],
  4: [770, 1209], 5: [770, 1336], 6: [770, 1477],
  7: [852, 1209], 8: [852, 1336], 9: [852, 1477],
  "*": [941, 1209], 0: [941, 1336], "#": [941, 1477],
};

/** Key tones for phone menus ("press 1 for ..."). */
export function dtmf(keys) {
  const parts = [];
  for (const key of String(keys)) {
    const pair = DTMF[key];
    if (!pair) continue;
    const tone = Buffer.alloc(RATE * 0.16 * 2);
    for (let i = 0; i < tone.length / 2; i++) {
      const t = (2 * Math.PI * i) / RATE;
      tone.writeInt16LE(Math.round(6000 * (Math.sin(pair[0] * t) + Math.sin(pair[1] * t))), i * 2);
    }
    parts.push(tone, Buffer.alloc(RATE * 0.1 * 2));
  }
  return Buffer.concat(parts);
}

/** Mixes two mono tracks of the same timeline. */
export function mix(a, b) {
  const len = Math.max(a.length, b.length);
  const out = Buffer.alloc(len);
  for (let i = 0; i + 1 < len; i += 2) {
    const s = (i + 1 < a.length ? a.readInt16LE(i) : 0) + (i + 1 < b.length ? b.readInt16LE(i) : 0);
    out.writeInt16LE(Math.max(-32768, Math.min(32767, s)), i);
  }
  return out;
}
