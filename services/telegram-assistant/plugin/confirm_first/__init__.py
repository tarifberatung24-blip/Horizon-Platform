"""Hermes plugin: the assistant asks in the chat before it sends, pays or deletes."""

from __future__ import annotations

import logging
import os
from typing import Any, Optional

from .rules import DELETE, QUESTION, describe, not_done_note, reason_to_ask, refs_from_snapshot

logger = logging.getLogger(__name__)

_MAX_SESSIONS = 50
_refs_by_session: dict[str, dict[str, str]] = {}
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
    return f"{response_text}\n\n{not_done_note(refused)}" if refused else None


def _on_post_tool_call(tool_name: str = "", result: Any = None, session_id: str = "", **_: Any) -> None:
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
    refs = _refs_by_session.get(session_id, {})
    try:
        _remember_chat(session_id)
        reason = reason_to_ask(tool_name, args, refs)
        if reason is None:
            return None
        if tool_name == "terminal" and reason == DELETE and _hermes_asks_itself(str(args.get("command") or "")):
            return None
        return {"action": "approve", "message": describe(tool_name, args, reason, refs)}
    except Exception:
        logger.exception("confirm_first failed for %s", tool_name)
        return {"action": "block", "message": "The confirmation check failed, so this action did not run."}


def register(ctx: Any) -> None:
    ctx.register_hook("pre_tool_call", _on_pre_tool_call)
    ctx.register_hook("post_tool_call", _on_post_tool_call)
    ctx.register_hook("post_approval_response", _on_approval_response)
    ctx.register_hook("transform_llm_output", _on_llm_output)
