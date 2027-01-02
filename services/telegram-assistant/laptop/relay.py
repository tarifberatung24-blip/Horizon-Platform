"""MCP server that Hermes starts. Passes tool calls to the desktop driver on the owner's laptop.

It is always there, also while the laptop is off, so the assistant can say that the laptop is off
instead of losing the tools. Pictures are left out because the model cannot see them.
"""

from __future__ import annotations

import json
import os
import select
import socket
import sys
from pathlib import Path
from typing import Any, Optional

SOCKET = os.environ.get("LAPTOP_SOCKET", "/run/laptop-link/laptop.sock")
CALL_TIMEOUT = 90
OFF = (
    "The owner's laptop is not connected: it is off, asleep, offline, or nobody is signed in to Windows. "
    "Nothing was done. Tell the owner this and do not try another way."
)
LOST = (
    "The connection to the laptop broke during this call. The action may or may not have happened. "
    "Look at the laptop again before you repeat anything, and tell the owner."
)
TOOLS = json.loads((Path(__file__).parent / "tools.json").read_text(encoding="utf-8"))


class Laptop:
    def __init__(self) -> None:
        self._conn: Optional[socket.socket] = None
        self._lines: Any = None
        self._next_id = 0

    def close(self) -> None:
        if self._conn:
            self._lines.close()
            self._conn.close()
        self._conn = None

    def _connect(self) -> None:
        self._conn = socket.socket(socket.AF_UNIX, socket.SOCK_STREAM)
        self._conn.settimeout(CALL_TIMEOUT)
        self._lines = self._conn.makefile("r", encoding="utf-8", newline="\n")
        self._conn.connect(SOCKET)
        client = {"name": "telegram-assistant", "version": "1"}
        self._request("initialize", {"protocolVersion": "2025-06-18", "capabilities": {}, "clientInfo": client})
        self._send({"jsonrpc": "2.0", "method": "notifications/initialized"})

    def _hung_up(self) -> bool:
        """Between calls the laptop sends nothing, so readable data here means it closed the connection."""
        return bool(select.select([self._conn], [], [], 0)[0]) and not self._conn.recv(1, socket.MSG_PEEK)

    def _send(self, message: dict[str, Any]) -> None:
        self._conn.sendall((json.dumps(message) + "\n").encode())

    def _request(self, method: str, params: dict[str, Any]) -> dict[str, Any]:
        self._next_id += 1
        self._send({"jsonrpc": "2.0", "id": self._next_id, "method": method, "params": params})
        while True:
            line = self._lines.readline()
            if not line:
                raise ConnectionError("laptop closed the connection")
            answer = json.loads(line)
            if answer.get("id") == self._next_id and "method" not in answer:
                return answer

    def call(self, params: dict[str, Any]) -> dict[str, Any]:
        """Never repeats a call: a click that was already sent must not happen twice."""
        if self._conn and self._hung_up():
            self.close()
        if self._conn is None:
            try:
                self._connect()
            except (OSError, ValueError):
                self.close()
                return _error(OFF)
        try:
            answer = self._request("tools/call", params)
        except (OSError, ValueError):
            self.close()
            return _error(LOST)
        if "error" in answer:
            return _error(str(answer["error"].get("message") or answer["error"]))
        result = answer.get("result") or {}
        texts = [b for b in result.get("content") or [] if b.get("type") == "text"]
        return {"content": texts or [{"type": "text", "text": "Done, no details."}], "isError": bool(result.get("isError"))}


def _error(text: str) -> dict[str, Any]:
    return {"content": [{"type": "text", "text": text}], "isError": True}


def handle(message: dict[str, Any], laptop: Laptop) -> Optional[dict[str, Any]]:
    method, params = message.get("method"), message.get("params") or {}
    if "id" not in message:
        return None
    if method == "initialize":
        result: dict[str, Any] = {
            "protocolVersion": params.get("protocolVersion") or "2025-06-18",
            "capabilities": {"tools": {}},
            "serverInfo": {"name": "laptop", "version": "1"},
        }
    elif method == "tools/list":
        result = {"tools": TOOLS}
    elif method == "tools/call":
        known = params.get("name") in {t["name"] for t in TOOLS}
        result = laptop.call({"name": params["name"], "arguments": params.get("arguments") or {}}) if known else _error("Unknown tool.")
    elif method == "ping":
        result = {}
    else:
        return {"jsonrpc": "2.0", "id": message["id"], "error": {"code": -32601, "message": f"Unknown method {method}"}}
    return {"jsonrpc": "2.0", "id": message["id"], "result": result}


def main() -> None:
    laptop = Laptop()
    for line in sys.stdin:
        if line.strip():
            answer = handle(json.loads(line), laptop)
            if answer:
                print(json.dumps(answer), flush=True)


if __name__ == "__main__":
    main()
