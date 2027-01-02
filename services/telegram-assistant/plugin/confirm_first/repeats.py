"""Stops a command that keeps bringing the same result, also when only the file name changes.

Seen with the real model: 84 downloads of one missing exchange rate into bgn4.json, bgn5.json, ...
"""

from __future__ import annotations

import re
from typing import Any

_LIMIT = 3
_MAX_CONVERSATIONS = 50
_FILE = re.compile(r"(?<!\S)(?!\S*://)\S+\.(?:json|csv|zip|html?|txt|xml|pdf|log)\S*")
MESSAGE = (
    "This request already gave the same result 3 times, so it did not run again. The data may not exist. "
    "Think about why, use a different source or method, or tell the owner plainly that it could not be found."
)


class Repeats:
    def __init__(self) -> None:
        self._seen: dict[str, dict[str, tuple[str, int]]] = {}

    def start(self, session_id: str) -> None:
        self._seen.pop(session_id, None)

    def program_changed(self, session_id: str) -> None:
        """After an edit the same program can do something else. A download of the same address cannot."""
        seen = self._seen.get(session_id, {})
        for key in [key for key in seen if re.search(r"\bpython|\.(?:py|sh|js)\b", key)]:
            del seen[key]

    def saw(self, session_id: str, command: str, result: Any) -> None:
        if self.is_stuck(session_id, command):
            return
        outcome = re.sub(r"\d+", "", _FILE.sub("FILE", str(result or "")[:2000]))
        before, times = self._seen.setdefault(session_id, {}).get(_key(command), ("", 0))
        self._seen[session_id][_key(command)] = (outcome, times + 1 if outcome == before else 1)
        while len(self._seen) > _MAX_CONVERSATIONS:
            self._seen.pop(next(iter(self._seen)))

    def is_stuck(self, session_id: str, command: str) -> bool:
        return self._seen.get(session_id, {}).get(_key(command), ("", 0))[1] >= _LIMIT


def _key(command: str) -> str:
    return " ".join(_FILE.sub("FILE", command).split())
