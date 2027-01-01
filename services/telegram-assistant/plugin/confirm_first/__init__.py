"""Hermes plugin: the assistant asks in the chat before it sends, pays or deletes, and learns on request."""

from __future__ import annotations

import json
import logging
import os
from pathlib import Path
from typing import Any, Optional

from .busy import install
from .files import NewFiles
from .learn import LOAD_FIRST, Lessons, error_in, fitting_skills, programs_outside, use_skill_hint
from .model_request import prepare
from .repeats import MESSAGE, Repeats
from .rules import (
    DELETE,
    INLINE_PYTHON,
    JOB_REFUSAL,
    JOB_STOP,
    LAPTOP_TOOL,
    NO_SCRIPT_JOBS,
    PART,
    QUESTION,
    STARTUP,
    STOP_AFTER_NO,
    UNKNOWN_PROGRAM,
    USE_A_FILE,
    claims_work_note,
    describe,
    failed_note,
    imported_files,
    not_done_note,
    reason_to_ask,
    refs_from_snapshot,
    rows_from_laptop_view,
    script_paths,
    without_secret_requests,
)
from .scheduled import keep_cards_after_jobs
from .sources import Sources

logger = logging.getLogger(__name__)

_MAX_SESSIONS = 50
_MAX_SCRIPT_BYTES = 200_000
_MAX_SCRIPTS = 30
_CHANGES = {"write_file", "patch", "cronjob", LAPTOP_TOOL}
_lessons = Lessons()
_sources = Sources()
_new_files = NewFiles()
_repeats = Repeats()
_refs_by_session: dict[str, dict[str, str]] = {}
_laptop_by_session: dict[str, dict[str, str]] = {}
_chat_by_session: dict[str, str] = {}
_refused_by_chat: dict[str, list[tuple[str, str]]] = {}
_refused_in_job: dict[str, list[tuple[str, str]]] = {}  # Scheduled runs that were refused something.
_idle_sessions: set[str] = set()  # Conversations whose current answer has used no tool yet.
_failed_by_session: dict[str, dict[str, str]] = {}  # Per conversation: what was being changed -> the error.


def _is_job(session_id: str) -> bool:
    return session_id.startswith("cron_")  # How Hermes names the conversation of a scheduled run.


def _refuse_in_job(session_id: str, action: str) -> None:
    _refused_in_job.setdefault(session_id, []).append(("job", action))
    while len(_refused_in_job) > _MAX_SESSIONS:
        _refused_in_job.pop(next(iter(_refused_in_job)))


def _skills_folder() -> Path:
    return Path(os.getenv("HERMES_HOME") or Path.home() / ".hermes") / "skills"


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
    refused = _refused_in_job.get(session_id) or refused  # Kept, so the job stays stopped.
    failed = _failed_by_session.pop(session_id, None)
    # A refused action also comes back as an error, and its own line already says so.
    notes = [not_done_note(refused) if refused else failed_note(failed) if failed else None,
             claims_work_note(response_text) if session_id in _idle_sessions else None,
             _sources.note(session_id, response_text), _lessons.finish(session_id, _skills_folder())]
    _idle_sessions.discard(session_id)
    answer = "\n\n".join([_new_files.deliver(session_id, without_secret_requests(response_text)), *filter(None, notes)])
    return answer if answer != response_text else None


def _on_pre_llm_call(session_id: str = "", user_message: Any = None, **_: Any) -> Optional[dict[str, str]]:
    _failed_by_session.pop(session_id, None)
    _refused_by_chat.pop(_chat_by_session.get(session_id, ""), None)
    _sources.add(session_id, user_message)
    _idle_sessions.add(session_id)
    _new_files.start(session_id, user_message)
    _repeats.start(session_id)
    context = _lessons.start(session_id, user_message)
    if context is None:
        fitting = fitting_skills(user_message, _skills_folder())
        context = use_skill_hint(fitting) if fitting else None
    return {"context": context} if context else None


def _with_scripts(command: str, folder: str) -> str:
    """The command plus the programs it starts, so a saved skill cannot send or delete unseen."""
    start = Path(folder or os.getenv("TERMINAL_CWD") or os.getcwd())
    texts = [command]
    waiting = [start / os.path.expanduser(name) for name in script_paths(command) + imported_files(command)]
    seen: set[Path] = set()
    while waiting and len(seen) < _MAX_SCRIPTS:
        path = waiting.pop(0).resolve()
        if path in seen or not path.is_file():
            continue
        seen.add(path)
        with path.open(encoding="utf-8", errors="replace") as script:
            text = script.read(_MAX_SCRIPT_BYTES)
        texts.append(text)
        # Also what this program starts or imports, from its own folder or from where it runs.
        names = [os.path.expanduser(name) for name in script_paths(text)] + imported_files(text)
        waiting += [base / name for name in names for base in (path.parent, start)]
    return PART.join(texts)


def _action_text(tool: str, args: dict[str, Any]) -> str:
    key = {"terminal": "command", "execute_code": "code"}.get(tool)
    return _with_scripts(str(args.get(key) or ""), str(args.get("workdir") or "")) if key else json.dumps(args, ensure_ascii=False, default=str)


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
    _idle_sessions.discard(session_id)
    if _is_job(session_id) and JOB_REFUSAL in str(result):
        _refuse_in_job(session_id, str((args or {}).get("command") or tool_name))
    _lessons.saw(session_id, tool_name, args or {}, result)
    action = _action_text(tool_name, args or {})
    _sources.saw(session_id, tool_name, action, result)
    _new_files.saw(session_id, action, result, folder=str((args or {}).get("workdir") or ""))
    if tool_name == "terminal":
        _repeats.saw(session_id, str((args or {}).get("command") or ""), result)
    if tool_name in _CHANGES:
        _repeats.program_changed(session_id)
        target = str((args or {}).get("path") or (args or {}).get("name") or tool_name)
        failed = _failed_by_session.setdefault(session_id, {})
        failed.pop(target, None)
        error = error_in(result)
        if error:
            failed[target] = error
        while len(_failed_by_session) > _MAX_SESSIONS:
            _failed_by_session.pop(next(iter(_failed_by_session)))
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
        if session_id in _refused_in_job:
            return {"action": "block", "message": JOB_STOP}
        if tool_name == "cronjob" and (args.get("script") or args.get("no_agent")):
            return {"action": "block", "message": NO_SCRIPT_JOBS}
        if tool_name == "browser_vision":
            return {"action": "block", "message": "You cannot see pictures. Read the page with browser_snapshot, a PDF with pdftotext, a picture with tesseract."}
        too_long = _lessons.step(session_id, tool_name)
        if too_long:
            return {"action": "block", "message": too_long}
        not_saved = programs_outside(tool_name, args) or _lessons.odd_letters(session_id, tool_name, args)
        if not_saved:
            return {"action": "block", "message": not_saved}
        judged = args
        key = {"terminal": "command", "execute_code": "code"}.get(tool_name)
        if key:
            judged = {**args, key: _with_scripts(str(args.get(key) or ""), str(args.get("workdir") or ""))}
        reason = reason_to_ask(tool_name, judged, refs)
        if (key or reason) and _refused_by_chat.get(_chat_by_session[session_id]):
            return {"action": "block", "message": STOP_AFTER_NO}
        command = str(args.get("command") or "")
        if tool_name == "execute_code" or tool_name == "terminal" and INLINE_PYTHON.search(command):
            return {"action": "block", "message": USE_A_FILE}
        if tool_name == "terminal" and "HERMES_SKILL_DIR" in command:
            return {"action": "block", "message": LOAD_FIRST}
        if tool_name == "terminal" and _repeats.is_stuck(session_id, command):
            return {"action": "block", "message": MESSAGE}
        if reason is None:
            return None
        if _is_job(session_id):
            # An "approve" would be refused by Hermes, which then tells the model to try another way.
            _refuse_in_job(session_id, describe(tool_name, args, reason, refs).partition("\n\n")[2] or command)
            return {"action": "block", "message": JOB_STOP}
        if tool_name == "terminal" and reason in {DELETE, STARTUP, UNKNOWN_PROGRAM} and _hermes_asks_itself(command):
            return None
        return {"action": "approve", "message": describe(tool_name, args, reason, refs)}
    except Exception:
        logger.exception("confirm_first failed for %s", tool_name)
        return {"action": "block", "message": "The confirmation check failed, so this action did not run."}


def _on_message(gateway: Any = None, **_: Any) -> None:
    if gateway is not None:
        install(gateway)


def register(ctx: Any) -> None:
    keep_cards_after_jobs()
    ctx.register_middleware("llm_request", prepare)
    ctx.register_hook("pre_gateway_dispatch", _on_message)
    ctx.register_hook("pre_llm_call", _on_pre_llm_call)
    ctx.register_hook("pre_tool_call", _on_pre_tool_call)
    ctx.register_hook("post_tool_call", _on_post_tool_call)
    ctx.register_hook("post_approval_response", _on_approval_response)
    ctx.register_hook("transform_llm_output", _on_llm_output)
