#!/usr/bin/env python3
"""Speech recognition on our own machine, behind the OpenAI-compatible transcription call.

Model: NVIDIA Parakeet TDT 0.6B v3 (25 European languages, the language is detected). Audio is never stored.
Usage: python stt_server.py [port] [model folder]
"""
import io
import json
import sys
import threading
import wave
from email import message_from_bytes
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

import numpy as np
import onnx_asr

PORT = int(sys.argv[1]) if len(sys.argv) > 1 else 8100
MODEL = onnx_asr.load_model("nemo-parakeet-tdt-0.6b-v3", *sys.argv[2:3], quantization="int8")
LOCK = threading.Lock()
MAX_BYTES = 4_000_000


def transcribe(wav: bytes) -> str:
    with wave.open(io.BytesIO(wav)) as f:
        if f.getsampwidth() != 2 or f.getnchannels() != 1:
            raise ValueError("expected 16-bit mono WAV")
        rate = f.getframerate()
        pcm = np.frombuffer(f.readframes(f.getnframes()), np.int16).astype(np.float32) / 32768
    if len(pcm) < rate * 0.1:
        return ""
    with LOCK:
        return MODEL.recognize(pcm, sample_rate=rate)


class Handler(BaseHTTPRequestHandler):
    def do_POST(self):
        size = int(self.headers.get("content-length", 0))
        if self.path != "/v1/audio/transcriptions" or not 0 < size <= MAX_BYTES:
            return self.reply(404, {"error": "unknown path or bad size"})
        head = f"Content-Type: {self.headers['content-type']}\r\n\r\n".encode()
        form = message_from_bytes(head + self.rfile.read(size))
        parts = form.get_payload() if form.is_multipart() else []
        file = next((p for p in parts if p.get_param("name", header="content-disposition") == "file"), None)
        if file is None:
            return self.reply(400, {"error": "file is missing"})
        try:
            self.reply(200, {"text": transcribe(file.get_payload(decode=True))})
        except (ValueError, wave.Error, EOFError) as error:
            self.reply(400, {"error": str(error)})

    def reply(self, status, body):
        data = json.dumps(body, ensure_ascii=False).encode()
        try:
            self.send_response(status)
            self.send_header("content-type", "application/json")
            self.send_header("content-length", str(len(data)))
            self.end_headers()
            self.wfile.write(data)
        except (BrokenPipeError, ConnectionResetError):
            pass  # the caller went on talking, so the agent no longer needs this text

    def log_message(self, *_):
        pass


if __name__ == "__main__":
    print(f"speech recognition on 127.0.0.1:{PORT}", flush=True)
    ThreadingHTTPServer(("127.0.0.1", PORT), Handler).serve_forever()
