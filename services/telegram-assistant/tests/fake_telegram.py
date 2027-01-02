"""A stand-in for the Telegram Bot API, so the whole assistant can be tested without a real bot.

Only for tests. It keeps every message the bot sends and lets the test write to the bot
and press its buttons, the way the owner would.
"""

from __future__ import annotations

import json
import re
import threading
import time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import parse_qs

OWNER = {"id": 4242, "is_bot": False, "first_name": "Owner", "username": "owner"}
CHAT = {"id": 4242, "type": "private", "first_name": "Owner"}
BOT = {"id": 777, "is_bot": True, "first_name": "Assistant", "username": "test_assistant_bot",
       "can_join_groups": False, "can_read_all_group_messages": False, "supports_inline_queries": False}


class FakeTelegram:
    def __init__(self, port: int) -> None:
        self.updates: list[dict] = []
        self.messages: dict[int, dict] = {}
        self.files: dict[str, bytes] = {}  # What the bot sent to the chat, by file name.
        self.uploads: dict[str, bytes] = {}  # Files the owner sent to the bot.
        self._next_id = 1
        self._changed = threading.Condition()
        fake = self

        class Handler(BaseHTTPRequestHandler):
            def log_message(self, *_: object) -> None:
                pass

            def do_GET(self) -> None:
                upload = fake.uploads.get(self.path.rsplit("/", 1)[-1])
                if upload is None:
                    self._reply({})
                    return
                self.send_response(200)
                self.send_header("content-length", str(len(upload)))
                self.end_headers()
                self.wfile.write(upload)

            def do_POST(self) -> None:
                raw = self.rfile.read(int(self.headers.get("content-length") or 0))
                if "json" in (self.headers.get("content-type") or ""):
                    data = json.loads(raw or "{}")
                elif "multipart" in (self.headers.get("content-type") or ""):
                    data = {"files": self._uploaded(raw)}
                else:
                    data = {k: v[-1] for k, v in parse_qs(raw.decode()).items()}
                self._reply(data)

            def _uploaded(self, raw: bytes) -> dict[str, bytes]:
                boundary = re.search(r"boundary=\"?([^\";]+)", self.headers["content-type"]).group(1)
                files = {}
                for part in raw.split(b"--" + boundary.encode()):
                    head, _, body = part.partition(b"\r\n\r\n")
                    name = re.search(rb'filename="([^"]+)"', head)
                    if name:
                        files[name.group(1).decode("utf-8", "replace")] = body.removesuffix(b"\r\n")
                return files

            def _reply(self, data: dict) -> None:
                body = json.dumps({"ok": True, "result": fake.handle(self.path.split("?")[0].rsplit("/", 1)[-1], data)})
                self.send_response(200)
                self.send_header("content-type", "application/json")
                self.end_headers()
                try:
                    self.wfile.write(body.encode())
                except BrokenPipeError:
                    pass

        self.server = ThreadingHTTPServer(("127.0.0.1", port), Handler)
        self.server.daemon_threads = True
        threading.Thread(target=self.server.serve_forever, daemon=True).start()

    def _id(self) -> int:
        self._next_id += 1
        return self._next_id

    def handle(self, method: str, data: dict) -> object:
        with self._changed:
            if method == "getMe":
                return BOT
            if method == "getUpdates":
                offset = int(data.get("offset") or 0)
                deadline = time.time() + min(float(data.get("timeout") or 0), 5)
                while True:
                    ready = [u for u in self.updates if u["update_id"] >= offset]
                    left = deadline - time.time()
                    if ready or left <= 0:
                        return ready
                    self._changed.wait(left)
            if method in {"sendMessage", "editMessageText"}:
                markup = data.get("reply_markup")
                message = {"message_id": int(data.get("message_id") or self._id()), "date": int(time.time()),
                           "chat": CHAT, "from": BOT, "text": data.get("text", "")}
                if markup:
                    message["reply_markup"] = json.loads(markup) if isinstance(markup, str) else markup
                self.messages[message["message_id"]] = {**message, "at": time.time()}
                self._changed.notify_all()
                return message
            if data.get("files"):
                self.files |= data["files"]
                return {"message_id": self._id(), "date": int(time.time()), "chat": CHAT, "from": BOT}
            if method == "getFile":
                name = data["file_id"]
                return {"file_id": name, "file_unique_id": name, "file_size": len(self.uploads[name]), "file_path": f"files/{name}"}
            if method == "getWebhookInfo":
                return {"url": "", "has_custom_certificate": False, "pending_update_count": 0}
            if method in {"getMyCommands", "getForumTopicIconStickers"}:
                return []
            return True

    def _push(self, update: dict) -> None:
        with self._changed:
            self.updates.append({"update_id": self._id(), **update})
            self._changed.notify_all()

    def write(self, text: str) -> None:
        entity = [{"type": "bot_command", "offset": 0, "length": len(text.split()[0])}] if text.startswith("/") else []
        self._push({"message": {"message_id": self._id(), "date": int(time.time()), "chat": CHAT, "from": OWNER,
                                "text": text, "entities": entity}})

    def send_file(self, kind: str, path: Path, caption: str = "") -> None:
        """kind is "voice" or "photo"."""
        self.uploads[path.name] = path.read_bytes()
        file = {"file_id": path.name, "file_unique_id": path.name, "file_size": path.stat().st_size}
        content = {"voice": {**file, "duration": 5, "mime_type": "audio/ogg"}, "photo": [{**file, "width": 1100, "height": 900}]}[kind]
        self._push({"message": {"message_id": self._id(), "date": int(time.time()), "chat": CHAT, "from": OWNER,
                                kind: content, **({"caption": caption} if caption else {})}})

    def press(self, message: dict, data: str) -> None:
        clean = {k: v for k, v in message.items() if k != "at"}
        self._push({"callback_query": {"id": str(self._id()), "from": OWNER, "chat_instance": "1",
                                       "message": clean, "data": data}})
