"""Gets the files of an answer into the chat.

A small model makes a document, says it is ready, and forgets to send it. And when it does ask to
send it, Hermes refuses without a word: everything under /var/lib is closed, because keys can lie
there too. So a document or picture is copied to Hermes' own folder for sending, and only that copy goes out.
"""

from __future__ import annotations

import os
import re
import shutil
import time
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any

_EXTENSIONS = "pdf|docx|xlsx|pptx|odt|ods|ics|epub"  # Not csv and zip: those are mostly downloaded data.
_OTHERS = "csv|zip|png|jpg|jpeg|webp|gif|svg|txt|mp3|ogg|wav|mp4"
_MEDIA = re.compile(rf"MEDIA:\s*[`'\"]?((?:~/|/)[^\n`'\"]+?\.(?:{_EXTENSIONS}|{_OTHERS}))\b[`'\"]?", re.IGNORECASE)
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

    def deliver(self, session_id: str, answer: str) -> str:
        """The answer with MEDIA lines that Hermes accepts, for the files it names or this turn has made."""
        turn = self._turns.pop(session_id, None)
        if "MEDIA:" in answer:
            missing: list[str] = []
            answer = _MEDIA.sub(lambda match: _sendable(match.group(1), missing), answer)
            return "\n\n".join([answer, *(f"⚠️ Не намирам файла и не го пратих: {name}" for name in missing)])
        if turn is None or not turn.wanted:
            return answer
        made = {}
        for path in turn.paths:
            try:
                info = path.stat()
            except OSError:
                continue
            if path.is_file() and info.st_mtime >= turn.started and "skills" not in path.parts:
                made[path.resolve()] = info.st_mtime
        newest = sorted(made, key=made.__getitem__)[-_MAX_FILES:]
        return "\n\n".join(filter(None, [answer, "\n".join(_sendable(str(path), []) for path in newest)]))


def _sendable(name: str, missing: list[str]) -> str:
    path = Path(os.path.expanduser(name)).resolve()
    if not path.is_file():
        missing.append(path.name)
        return ""
    home = Path.home().resolve()
    hermes = Path(os.getenv("HERMES_HOME") or home / ".hermes").resolve()
    inside = path.relative_to(home).parts if path.is_relative_to(home) else ()
    # Files elsewhere, in Hermes' own folder or in a hidden one stay under Hermes' own rules.
    if not inside or path.is_relative_to(hermes) or any(part.startswith(".") for part in inside):
        return f"MEDIA:{path}"
    outbox = hermes / "cache" / "documents"
    outbox.mkdir(parents=True, exist_ok=True)
    return f"MEDIA:{shutil.copyfile(path, outbox / path.name)}"
