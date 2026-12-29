"""Hermes plugin: the assistant asks in the chat before it sends, pays or deletes, and learns on request."""

from __future__ import annotations

import json
import logging
import os
from pathlib import Path
from typing import Any, Optional

from .learn import Lessons
from .rules import (
    DELETE,
    LAPTOP_TOOL,
    QUESTION,
    describe,
    not_done_note,
    reason_to_ask,
    refs_from_snapshot,
    rows_from_laptop_view,
    script_paths,
)

logger = logging.getLogger(__name__)

_MAX_SESSIONS = 50
_MAX_SCRIPT_BYTES = 200_000
_lessons = Lessons()
_refs_by_session: dict[str, dict[str, str]] = {}
_laptop_by_session: dict[str, dict[str, str]] = {}
_chat_by_session: dict[str, str] = {}
_refused_by_chat: dict[str, list[tuple[str, str]]] = {}


def _hermes_asks_itself(command: str) -> bool:
    """True when Hermes' own guard will show a card for this command, so ours would be a second one."""
    if os.getenv("TERMINAL_ENV", "local").strip().lower() not in {"", "local"}:
        return False
    from tools.approval import detect_dangerous_command, get_current_session_key, is_approved

    dangerous, pattern_key, _ = detect_dangerous_command(command)
    # After "Session" or "Always" Hermes stops asking for the whole pattern. We keep asking.
    return bool(dangerous) and not is_approved(get_current_session_key(), pattern_key)


def _remember_chat(session_id: str) -> None:
    from tools.approval import get_current_session_key

    _chat_by_session.pop(session_id, None)
    _chat_by_session[session_id] = get_current_session_key()
    while len(_chat_by_session) > _MAX_SESSIONS:
        _refused_by_chat.pop(_chat_by_session.pop(next(iter(_chat_by_session))), None)


def _on_approval_response(
    command: str = "", description: str = "", session_key: str = "", choice: str = "", **_: Any
) -> None:
    if choice in {"deny", "timeout"}:
        # On our own cards the command is only a tool label, the action is in our question.
        action = description.partition("\n\n")[2] if description.startswith(QUESTION) else command
        _refused_by_chat.setdefault(session_key, []).append((choice, action))


def _on_llm_output(response_text: str = "", session_id: str = "", **_: Any) -> Optional[str]:
    """Small models sometimes claim a refused action happened, so the fact is added by code."""
    refused = _refused_by_chat.pop(_chat_by_session.get(session_id, ""), None)
    notes = [not_done_note(refused) if refused else None, _lessons.finish(session_id)]
    return "\n\n".join([response_text, *filter(None, notes)]) if any(notes) else None


def _on_pre_llm_call(session_id: str = "", user_message: Any = None, **_: Any) -> Optional[dict[str, str]]:
    context = _lessons.start(session_id, user_message)
    return {"context": context} if context else None


def _with_scripts(command: str, folder: str) -> str:
    """The command plus the programs it starts, so a saved skill cannot send or delete unseen."""
    texts = [command]
    for name in script_paths(command):
        path = Path(folder or os.getenv("TERMINAL_CWD") or os.getcwd(), os.path.expanduser(name))
        if path.is_file():
            with path.open(encoding="utf-8", errors="replace") as script:
                texts.append(script.read(_MAX_SCRIPT_BYTES))
    return "\n".join(texts)


def _plain(result: Any) -> str:
    """The text inside a tool result, which Hermes wraps as JSON."""
    try:
        data = json.loads(result)
        return str(data.get("result") or data.get("error") or "")
    except (TypeError, ValueError, AttributeError):
        return str(result or "")


def _on_post_tool_call(
    tool_name: str = "", args: Optional[dict[str, Any]] = None, result: Any = None, session_id: str = "", **_: Any
) -> None:
    _lessons.saw(session_id, tool_name, args or {}, result)
    if tool_name == LAPTOP_TOOL:
        _laptop_by_session.pop(session_id, None)
        _laptop_by_session[session_id] = rows_from_laptop_view(_plain(result))
        while len(_laptop_by_session) > _MAX_SESSIONS:
            _laptop_by_session.pop(next(iter(_laptop_by_session)))
        return
    if not tool_name.startswith("browser_"):
        return
    # Any browser action can change the page, so old element ids stop being trusted.
    refs = refs_from_snapshot(str(result or "").replace("\\n", "\n"))
    if refs or tool_name in {"browser_navigate", "browser_click", "browser_back", "browser_press"}:
        _refs_by_session.pop(session_id, None)
        _refs_by_session[session_id] = refs
        while len(_refs_by_session) > _MAX_SESSIONS:
            _refs_by_session.pop(next(iter(_refs_by_session)))


def _on_pre_tool_call(
    tool_name: str = "", args: Optional[dict[str, Any]] = None, session_id: str = "", **_: Any
) -> Optional[dict[str, str]]:
    args = args or {}
    refs = (_laptop_by_session if tool_name == LAPTOP_TOOL else _refs_by_session).get(session_id, {})
    try:
        _remember_chat(session_id)
        judged = args
        if tool_name == "terminal":
            judged = {**args, "command": _with_scripts(str(args.get("command") or ""), str(args.get("workdir") or ""))}
        reason = reason_to_ask(tool_name, judged, refs)
        if reason is None:
            return None
        if tool_name == "terminal" and reason == DELETE and _hermes_asks_itself(str(args.get("command") or "")):
            return None
        return {"action": "approve", "message": describe(tool_name, args, reason, refs)}
    except Exception:
        logger.exception("confirm_first failed for %s", tool_name)
        return {"action": "block", "message": "The confirmation check failed, so this action did not run."}


def register(ctx: Any) -> None:
    ctx.register_hook("pre_llm_call", _on_pre_llm_call)
    ctx.register_hook("pre_tool_call", _on_pre_tool_call)
    ctx.register_hook("post_tool_call", _on_post_tool_call)
    ctx.register_hook("post_approval_response", _on_approval_response)
    ctx.register_hook("transform_llm_output", _on_llm_output)
