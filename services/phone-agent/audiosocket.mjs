// Asterisk AudioSocket: 1 byte kind, 2 bytes big-endian length, payload.
import { FRAME_BYTES, FRAME_MS } from "./audio.mjs";

const KIND = { HANGUP: 0x00, UUID: 0x01, AUDIO: 0x10 };
const SILENCE = Buffer.alloc(FRAME_BYTES);

function packet(kind, payload = Buffer.alloc(0)) {
  const head = Buffer.alloc(3);
  head[0] = kind;
  head.writeUInt16BE(payload.length, 1);
  return Buffer.concat([head, payload]);
}

/**
 * One phone line. Calls onId(uuid), onFrame(20 ms pcm), onClose().
 * nextFrame() is asked for a frame every 20 ms; null means silence.
 */
export class PhoneLine {
  constructor(socket, { onId, onFrame, onClose, nextFrame }) {
    this.socket = socket;
    this.closed = false;
    let pending = Buffer.alloc(0);
    let audio = Buffer.alloc(0);

    const close = () => {
      if (this.closed) return;
      this.closed = true;
      clearInterval(this.timer);
      socket.destroy();
      onClose?.();
    };
    this.close = close;

    socket.setNoDelay(true);
    socket.on("data", (chunk) => {
      pending = Buffer.concat([pending, chunk]);
      while (pending.length >= 3) {
        const size = pending.readUInt16BE(1);
        if (pending.length < 3 + size) break;
        const kind = pending[0];
        const body = pending.subarray(3, 3 + size);
        pending = pending.subarray(3 + size);
        if (kind === KIND.UUID) onId?.(formatUuid(body));
        else if (kind === KIND.HANGUP) return close();
        else if (kind === KIND.AUDIO) {
          audio = Buffer.concat([audio, body]);
          while (audio.length >= FRAME_BYTES) {
            onFrame?.(Buffer.from(audio.subarray(0, FRAME_BYTES)));
            audio = audio.subarray(FRAME_BYTES);
          }
        }
      }
    });
    socket.on("close", close);
    socket.on("error", close);

    // Paced by the clock, not by counting timer ticks: timers drift, a phone line does not.
    const started = performance.now();
    let sent = 0;
    this.timer = setInterval(() => {
      const due = Math.floor((performance.now() - started) / FRAME_MS);
      if (due - sent > 10) sent = due - 1;
      while (sent < due && !this.closed) {
        socket.write(packet(KIND.AUDIO, nextFrame?.() ?? SILENCE));
        sent++;
      }
    }, FRAME_MS / 2);
  }

  hangup() {
    if (this.closed) return;
    this.socket.write(packet(KIND.HANGUP), () => this.close());
  }
}

function formatUuid(raw) {
  const h = raw.toString("hex");
  return [h.slice(0, 8), h.slice(8, 12), h.slice(12, 16), h.slice(16, 20), h.slice(20)].join("-");
}
