"""Puts a document the assistant has just made under its answer, because a small model makes
the file, says it is ready, and forgets to send it to the chat."""

from __future__ import annotations

import os
import re
import time
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any

_EXTENSIONS = "pdf|docx|xlsx|pptx|odt|ods|csv|ics|zip|epub"
_PATH = re.compile(rf"[^\s'\"`<>|()\[\]{{}},;=]+\.(?:{_EXTENSIONS})\b", re.IGNORECASE)
_WANTS_FILE = re.compile(r"прат|изпрат|файл|направ|създа|генерир|подготв|напиши|pdf|писмо|документ|таблиц|научи", re.IGNORECASE)
_MAX_FILES = 3
_MAX_CONVERSATIONS = 50


@dataclass
class _Turn:
    started: float
    wanted: bool
    paths: set[Path] = field(default_factory=set)


class NewFiles:
    def __init__(self) -> None:
        self._turns: dict[str, _Turn] = {}

    def start(self, session_id: str, message: Any) -> None:
        self._turns.pop(session_id, None)
        # One second back, because some disks store the time without fractions.
        self._turns[session_id] = _Turn(time.time() - 1, bool(_WANTS_FILE.search(str(message or ""))))
        while len(self._turns) > _MAX_CONVERSATIONS:
            self._turns.pop(next(iter(self._turns)))

    def saw(self, session_id: str, *texts: Any, folder: str = "") -> None:
        turn = self._turns.get(session_id)
        if turn is None:
            return
        places = [Path(folder)] if folder else []
        places += [Path.cwd(), Path.home()]
        for text in texts:
            for name in _PATH.findall(str(text or "").replace("\\n", "\n")):
                turn.paths.update(place / os.path.expanduser(name.removeprefix("MEDIA:")) for place in places)

    def attach(self, session_id: str, answer: str) -> str:
        """The MEDIA lines Hermes turns into files in the chat, or nothing."""
        turn = self._turns.pop(session_id, None)
        if turn is None or not turn.wanted or "MEDIA:" in answer:
            return ""
        made = {}
        for path in turn.paths:
            try:
                info = path.stat()
            except OSError:
                continue
            if path.is_file() and info.st_mtime >= turn.started and "skills" not in path.parts:
                made[path.resolve()] = info.st_mtime
        newest = sorted(made, key=made.__getitem__)[-_MAX_FILES:]
        return "\n".join(f"MEDIA:{path}" for path in newest)
