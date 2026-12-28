"""Decides which tool calls need the owner's yes. Pure functions, no Hermes imports.

This is a filter over what the model is about to do, not a sandbox: code that hides its
intent on purpose can get past it. The real limit is that the server holds no mail, bank
or Horizon credentials.
"""

from __future__ import annotations

import re
from typing import Any, Iterable, Mapping, Optional

DELETE = "изтриване"
SEND = "изпращане навън"
PAY = "плащане или потвърждаване в сайт"
QUESTION = "Да го направя ли? Това е "
SETTINGS = "промяна на собствените му настройки"


def _rx(pattern: str) -> re.Pattern[str]:
    return re.compile(pattern, re.IGNORECASE | re.DOTALL)


_CMD = r"(?:^|[\s;&|(`'\"/])"

_SHELL_DELETE = _rx(
    _CMD + r"(?:rm|rmdir|unlink|shred|truncate|wipefs|mkfs\S*|dropdb)\s"
    r"|\bfind\b.*\s-delete\b"
    r"|\bgit\s+(?:clean|reset\s+--hard|branch\s+-D|push\s.*--delete)"
    r"|\bdocker\s.*\b(?:rm|prune)\b"
    r"|\brsync\b.*--delete"
    r"|\b(?:drop\s+(?:table|database|schema)|delete\s+from)\b"
)
_SHELL_SEND = _rx(
    _CMD + r"(?:mail|mailx|mutt|sendmail|msmtp|swaks|scp|sftp|ftp|rsync|ssh|nc|ncat|telnet)\s"
    r"|\bcurl\b.*(?:\s-X\s*['\"]?(?:POST|PUT|PATCH|DELETE)|\s--request[\s=]['\"]?(?:POST|PUT|PATCH|DELETE)"
    r"|\s-(?:d|F|T)|\s--(?:data|form|json|upload-file|mail-))"
    r"|\bwget\b.*--(?:post|body|method)"
    r"|\bgit\s+push\b|\bgh\s+\w+\s+(?:create|merge|comment|close|delete|edit)\b|\bgh\s+api\b"
    r"|\b(?:npm|pnpm|yarn|twine)\s+(?:publish|upload)\b"
    r"|\bhermes\s+send\b"
)
_CODE_DELETE = _rx(
    r"\b(?:os\.(?:remove|unlink|rmdir|removedirs|truncate)|shutil\.(?:rmtree|move)|send2trash)\b"
    r"|\.(?:unlink|rmdir|rmtree)\s*\("
    r"|\bfs\.(?:rm|unlink|rmdir)\w*\s*\("
)
_CODE_SEND = _rx(
    r"\bsmtplib\b|\bnodemailer\b|\bparamiko\b|\bftplib\b|\btelnetlib\b"
    r"|\.(?:post|put|patch|delete)\s*\("
    r"|\bmethod\s*[=:]\s*['\"](?:POST|PUT|PATCH|DELETE)"
    r"|\burlopen\s*\([^)]*data\s*="
    r"|\bsocket\.(?:socket|create_connection)\b"
)
_SETTINGS = _rx(r"\.hermes\b|\bHERMES_|\bhermes\s+(?:config|plugins|tools|gateway|pairing|auth|setup)\b")

# Button words in the languages the owner's sites use: de, bg, en.
_COMMIT_WORDS = _rx(
    r"senden|absenden|abschicken|einreichen|kaufen|bezahl|zahlungspflichtig|bestell|buchen|überweis|"
    r"kündig|lösch|entfern|unterschreib|bestätig|zustimm|veröffentlich|registrier|anmelden|"
    r"изпрат|плат|купи|поръч|изтри|премахн|потвърд|подпи|публикув|резервир|регистр|откаж|прекрат|"
    r"\b(?:send|submit|pay|buy|order|purchase|checkout|book|delete|remove|confirm|sign|publish|post|"
    r"transfer|cancel|subscribe|register|agree|accept)\b"
)
_REF_LINE = re.compile(r"^.*\[(?:[^\]\n]*\bref=|@)?(e\d+)\b[^\]\n]*\].*$", re.MULTILINE)

_READ_ONLY_CLICK_ROLES = re.compile(r"^\W*(?:link|tab|heading|textbox|searchbox|combobox|menuitem|option)\b", re.IGNORECASE)


def refs_from_snapshot(text: str) -> dict[str, str]:
    """Maps each element id in a page snapshot to its line, so a click can be judged by its label."""
    return {m.group(1): m.group(0).strip() for m in _REF_LINE.finditer(text or "")}


def _code_reason(text: str) -> Optional[str]:
    if _SETTINGS.search(text):
        return SETTINGS
    if _CODE_DELETE.search(text) or _SHELL_DELETE.search(text):
        return DELETE
    if _CODE_SEND.search(text) or _SHELL_SEND.search(text):
        return SEND
    return None


def _click_reason(ref: str, refs: Mapping[str, str]) -> Optional[str]:
    label = refs.get(ref.lstrip("@"))
    if label is None:
        return PAY  # Unknown target: ask rather than guess.
    if _COMMIT_WORDS.search(label):
        return PAY
    return None if _READ_ONLY_CLICK_ROLES.search(label) else PAY


def reason_to_ask(tool: str, args: Mapping[str, Any], refs: Mapping[str, str]) -> Optional[str]:
    """Returns why the owner must confirm this call, or None when it may just run."""
    if tool in {"terminal", "execute_code"}:
        return _code_reason(str(args.get("command") or args.get("code") or ""))
    if tool == "process":
        # Typing into a running program can confirm anything that program asks.
        return SEND if args.get("action") in {"write", "submit"} else None
    if tool == "send_message":
        return None if args.get("action") == "list" else SEND
    if tool in {"write_file", "patch"}:
        path = str(args.get("path") or args.get("file_path") or "")
        if _SETTINGS.search(path) or (tool == "patch" and _SETTINGS.search(str(args.get("patch") or ""))):
            return SETTINGS
        return DELETE if "*** Delete File" in str(args.get("patch") or "") else None
    if tool == "skill_manage":
        return DELETE if args.get("action") in {"delete", "remove_file"} else None
    if tool == "cronjob":
        return DELETE if args.get("action") in {"remove", "delete"} else None
    if tool == "browser_click":
        return _click_reason(str(args.get("ref") or ""), refs)
    if tool == "browser_press":
        return PAY if str(args.get("key") or "").lower() in {"enter", "return", "space", " "} else None
    if tool == "browser_dialog":
        return PAY if str(args.get("action") or "").lower() != "dismiss" else None
    if tool == "browser_console":
        return PAY if args.get("expression") else None
    if tool == "browser_cdp":
        return PAY
    return None


def describe(tool: str, args: Mapping[str, Any], reason: str, refs: Mapping[str, str]) -> str:
    """The question the owner reads in Telegram. Includes the exact action, so an
    'always' answer covers only that same action."""
    if tool == "browser_click":
        ref = str(args.get("ref") or "").lstrip("@")
        what = f"натискане на: {refs.get(ref, 'непознат бутон')}"
    else:
        shown = args.get("command") or args.get("code") or ""
        what = str(shown) if shown else f"{tool}: " + ", ".join(f"{k}={v}" for k, v in sorted(args.items()))
    if len(what) > 1500:
        what = what[:1500] + " … (съкратено)"
    return f"{QUESTION}{reason}.\n\n{what}"


def not_done_note(refused: Iterable[tuple[str, str]]) -> str:
    """The line the owner sees after a refusal, whatever the model says about it."""
    lines = []
    for choice, command in refused:
        why = "няма отговор навреме" if choice == "timeout" else "ти отказа"
        # Inline code: outside it Hermes takes a file path as "send this file to the chat".
        shown = " ".join(command.replace("`", "'").split())
        lines.append(f"⛔ НЕ е изпълнено ({why}): `{shown[:200]}`{' …' if len(shown) > 200 else ''}")
    return "\n".join(dict.fromkeys(lines))
