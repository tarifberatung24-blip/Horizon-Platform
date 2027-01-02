"""Names the links in an answer whose site was never really opened, because a small model
sometimes gives a page as its source after only seeing it in a search, or after a refusal."""

from __future__ import annotations

import json
import re
from typing import Any, Optional

from .learn import error_in

_HOST = re.compile(r"https?://(?:www\.)?([^\s/?#:)\]}>\"'`\\]+)", re.IGNORECASE)
_MAX_CONVERSATIONS = 50


def hosts(text: Any) -> set[str]:
    return {host.lower().rstrip(".,;") for host in _HOST.findall(str(text or ""))}


class Sources:
    def __init__(self) -> None:
        self._known: dict[str, set[str]] = {}

    def add(self, session_id: str, *texts: Any) -> None:
        known = self._known.pop(session_id, set())
        self._known[session_id] = known.union(*map(hosts, texts))
        while len(self._known) > _MAX_CONVERSATIONS:
            self._known.pop(next(iter(self._known)))

    def saw(self, session_id: str, tool: str, action: str, result: Any) -> None:
        """`action` is what was run, with the text of its scripts."""
        if tool == "web_search" or error_in(result):
            return
        if tool == "web_extract":
            self.add(session_id, *_pages_with_text(result))
        else:
            self.add(session_id, action, result)

    def note(self, session_id: str, answer: str) -> Optional[str]:
        missing = sorted(hosts(answer) - self._known.get(session_id, set()))
        return f"⚠️ Не съм отварял: {', '.join(missing)}. Провери го, преди да разчиташ на него." if missing else None


def _pages_with_text(result: Any) -> list[str]:
    try:
        pages = json.loads(result).get("results") or []
        return [f"{page.get('url')} {page.get('content')}" for page in pages if page.get("content")]
    except (TypeError, ValueError, AttributeError):
        return [str(result or "")]
