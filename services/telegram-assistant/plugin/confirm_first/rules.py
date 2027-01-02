"""Decides which tool calls need the owner's yes. Pure functions, no Hermes imports.

This is a filter over what the model is about to do, not a sandbox: code that hides its
intent on purpose can get past it. The real limit is that the server holds no mail, bank
or Horizon credentials.
"""

from __future__ import annotations

import ast
import re
from typing import Any, Iterable, Mapping, Optional

from .curl import mentions_curl, only_reads

DELETE = "изтриване"
SEND = "изпращане навън"
PAY = "плащане или потвърждаване в сайт"
QUESTION = "Да го направя ли? Това е "
SETTINGS = "промяна на собствените му настройки"
UNKNOWN_PROGRAM = "пускане на програма направо от интернет, без да съм я прочел"
STARTUP = "промяна на файл за вход или за автоматично стартиране на сървъра"
LAPTOP = "действие на лаптопа, което може да изпрати, плати, потвърди, презапише или изтрие нещо"
LAPTOP_TOOL = "mcp__laptop__computer"


PART = "\n\0\n"  # Between a command and the text of each program it starts.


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
    r"|\bwget\b.*--(?:post|body|method)"
    r"|\bgit\s+push\b|\bgh\s+\w+\s+(?:create|merge|comment|close|delete|edit)\b|\bgh\s+api\b"
    r"|\b(?:npm|pnpm|yarn|twine)\s+(?:publish|upload)\b"
    r"|\bhermes\s+send\b"
    r"|" + _CMD + r"(?:socat|aws|rclone|gsutil|s3cmd)\s|\bopenssl\s+s_client\b|/dev/(?:tcp|udp)/"
    r"|" + _CMD + r"(?-i:https?|xh)\s+(?:-\S+\s+)*(?:(?:POST|PUT|PATCH|DELETE)\s|\S+\s+\S*[=@]|\S+\s*<)"
    r"|\|\s*(?:sudo\s+)?(?:\S*/)?(?-i:https?|xh)\s"  # They send what is piped into them.
)
_CODE_DELETE = _rx(
    r"\b(?:os\.(?:remove|unlink|rmdir|removedirs|truncate)|shutil\.(?:rmtree|move)|send2trash)\b"
    r"|\.(?:unlink|rmdir|rmtree)\s*\("
    r"|\bfs\.(?:rm|unlink|rmdir)\w*\s*\("
)
_CODE_SEND = _rx(
    r"\bsmtplib\b|\bnodemailer\b|\bparamiko\b|\bftplib\b|\btelnetlib\b"
    r"|(?:\.|->)(?:post|put|patch|delete)\s*\("
    r"|\.request\s*\(\s*['\"](?:POST|PUT|PATCH|DELETE)"
    r"|\bmethod\s*[=:]\s*['\"](?:POST|PUT|PATCH|DELETE)"
    r"|\burlopen\s*\([^)]*data\s*="
    r"|\bsocket\.(?:socket|create_connection)\b"
)
_SETTINGS = _rx(r"\.hermes\b|laptop-link|laptop\.sock|\bHERMES_|\bhermes\s+(?:config|plugins|tools|gateway|pairing|auth|setup)\b")

# Files that open the server to somebody or start by themselves. _READ_BY_SHELL takes out "source ~/.bashrc".
_STARTUP = _rx(
    r"(?<![\w.\-])\.(?:ssh/|bashrc\b|bash_profile\b|bash_login\b|profile\b|zshrc\b"
    r"|config/(?:systemd|autostart)\b)|\bauthorized_keys\b|/etc/(?:cron|systemd|init\.d|sudoers|passwd|ssh)|\bcrontab\s+(?!-l\b)"
)
_READ_BY_SHELL = _rx(r"(?:\bsource|(?:^|[\s;&|])\.)\s+[\w./~$]+")
_FETCH = r"\b(?:curl|wget)\b"
_PIPED_IN = _rx(_FETCH + r"[^\n;]*\|\s*(?:(?:sudo|env|\w+=\S*)\s+)*(?:\S*/)?(?:ba|da|z)?(?:sh|python[\d.]*|perl|ruby|node|php)\s*(?:-\s*)?(?:$|[\n;&|])")
_FETCHED_FILE = _rx(_FETCH + r"[^\n;|]*?(?:\s-[a-z]*o\s*|\s--output[= ]|\s--output-document[= ]|>\s*)['\"]?([^\s'\";&|]+)")
_FETCHED_NAME = _rx(_FETCH + r"[^\n;|&]*?/([\w.-]+\.(?:py|sh|bash|js|pl|rb))\b")


def _runs_what_it_fetches(text: str) -> bool:
    """The program is not on the disk yet, so nobody could look into it."""
    if _PIPED_IN.search(text):
        return True
    names = {name.rpartition("/")[2] for name in _FETCHED_FILE.findall(text) + _FETCHED_NAME.findall(text)}
    return any(
        re.search(rf"(?:\b(?:bash|sh|python[\d.]*|node|perl|ruby|source)\s+(?:-\w+\s+)*|[;&|\n]\s*)['\"]?(?:[^\s'\"]*/)?{re.escape(name)}(?![\w.])", text)
        for name in names - {"", "null"}
    )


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

# On the laptop a dialog's plain "Yes" can be the step that deletes or sends.
_DIALOG_YES = _rx(r"\b(?:ok|yes|ja|да|weiter|continue|fortfahren|продължи|напред|next|run|ausführen|изпълни|install\w*|инсталир\w*)\b")
# Saving can put changed or emptied content over the owner's file.
_SAVE_WORDS = _rx(
    r"speicher|überschreib|ersetz|ausschneiden|leeren|verwerfen|запаз|запиш|запис|замен|презапи|изчист|изреж|"
    r"\b(?:save|overwrite|replace|cut|clear|discard|empty)\b"
)
_LAPTOP_FILLED = re.compile(r'\bvalue="(?!")')
_LAPTOP_ROW = re.compile(r"^\s*- \[(\d+)\] (.*)$", re.MULTILINE)
_LAPTOP_VIEW = re.compile(r"Current view (\d+)")
_CLICKS = ("click", "double_click")


def rows_from_laptop_view(text: str) -> dict[str, str]:
    """Maps "view:row" to the row's line in the last laptop view, so a click can be judged by its label."""
    view = _LAPTOP_VIEW.search(text or "")
    return {f"{view.group(1)}:{m.group(1)}": m.group(2) for m in _LAPTOP_ROW.finditer(text)} if view else {}


def _laptop_target(view: Any, target: Mapping[str, Any], refs: Mapping[str, str]) -> Optional[str]:
    """The label of what is clicked, or None when only its place on the screen is known."""
    if target.get("name"):
        return str(target["name"])
    line = refs.get(f"{view}:{target.get('row')}")
    return line if line and re.search(r'"[^"]*\w[^"]*"', line) else None


def _laptop_field_is_free(view: Any, target: Mapping[str, Any], refs: Mapping[str, str]) -> bool:
    """True when filling this field loses nothing: the view shows it, and it is empty or a dropdown."""
    if target.get("name"):
        lines = [line for line in refs.values() if f'"{target["name"]}"' in line]
    else:
        lines = [line for line in (refs.get(f"{view}:{target.get('row')}"),) if line]
    return bool(lines) and all(line.startswith("combo box") or not _LAPTOP_FILLED.search(line) for line in lines)


def _laptop_label_asks(label: str) -> bool:
    return any(words.search(label) for words in (_COMMIT_WORDS, _DIALOG_YES, _SAVE_WORDS))


def _laptop_step_asks(view: Any, step: Mapping[str, Any], refs: Mapping[str, str]) -> bool:
    for kind in _CLICKS:
        if kind in step:
            label = _laptop_target(view, step[kind] or {}, refs)
            return label is None or _laptop_label_asks(label)
    if "menu" in step:
        return _laptop_label_asks(" ".join(map(str, step["menu"] or [])))
    if "key" in step:
        return step["key"] in {"enter", "space", "delete", "backspace"}
    if "shortcut" in step:
        return step["shortcut"] not in {"find", "undo"}
    if "drag" in step:
        return True
    if "set" in step and not _laptop_field_is_free(view, step["set"] or {}, refs):
        return True
    text = step.get("insert") or (step.get("type") or {}).get("value") or (step.get("set") or {}).get("value") or ""
    return "\n" in str(text) or "\r" in str(text)


def _describe_laptop(args: Mapping[str, Any], refs: Mapping[str, str]) -> str:
    lines = []
    for step in args.get("actions") or []:
        kind, value = next(iter(step.items()), ("?", ""))
        if isinstance(value, Mapping) and kind != "scroll":
            label = _laptop_target(args.get("view"), value, refs) or f"място без надпис {value.get('point') or value.get('row')}"
            value = f"{label}" + (f" = {value['value']}" if "value" in value else "")
        lines.append(f"• {kind}: {value}")
    return "На лаптопа:\n" + "\n".join(lines)


_SCRIPT = re.compile(r"""(?:^|[\s=;&|('"])((?:[^\s;&|<>()'"]+)\.(?:py|sh|bash|js|mjs|cjs|ts|rb|pl|php))(?=$|[\s;&|<>)'"])""")


def script_paths(command: str) -> list[str]:
    return _SCRIPT.findall(command or "")


_IMPORT = re.compile(r"(?:^|[;'\"])[ \t]*(?:from[ \t]+([.\w]+)[ \t]+import\b|import[ \t]+([\w., \t]+))", re.MULTILINE)


def imported_files(text: str) -> list[str]:
    """Files next to a Python program that it may import. Names of installed packages simply do not exist there."""
    names = [name for m in _IMPORT.finditer(text or "") for name in (m.group(1) or m.group(2)).split(",")]
    modules = [name.split(" as ")[0].strip().strip(".").replace(".", "/") for name in names]
    return [file for module in modules if module for file in (f"{module}.py", f"{module}/__init__.py")]


def _code_reason(text: str) -> Optional[str]:
    if _SETTINGS.search(text):
        return SETTINGS
    if _CODE_DELETE.search(text) or _SHELL_DELETE.search(text):
        return DELETE
    if _CODE_SEND.search(text) or _SHELL_SEND.search(text):
        return SEND
    if _STARTUP.search(_READ_BY_SHELL.sub(" ", text)):
        return STARTUP
    if _runs_what_it_fetches(text.split(PART)[0]):
        return UNKNOWN_PROGRAM
    for part in text.split(PART):
        if mentions_curl(part) and not only_reads(part) or _python_request_has_data(part):
            return SEND
    return None


def _python_request_has_data(code: str) -> bool:
    """urllib sends as soon as a request gets data: Request(url, data=x), Request(url, x), urlopen(url, x)."""
    if not re.search(r"\b(?:Request|urlopen)\b", code):
        return False
    try:
        nodes = list(ast.walk(ast.parse(code)))
    except (SyntaxError, ValueError, RecursionError):
        return bool(re.search(r"\b(?:Request|urlopen)\s*\(.*\bdata\s*=", code, re.DOTALL))
    for node in nodes:
        if isinstance(node, ast.Attribute) and node.attr == "data" and isinstance(node.ctx, ast.Store):
            return True  # request.data = x
        if not isinstance(node, ast.Call) or getattr(node.func, "attr", getattr(node.func, "id", "")) not in {"Request", "urlopen"}:
            continue
        data = node.args[1:2] + [word.value for word in node.keywords if word.arg in {"data", None}]
        if any(isinstance(value, ast.Starred) for value in node.args) or any(
            not (isinstance(value, ast.Constant) and value.value is None) for value in data
        ):
            return True
    return False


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
        if _STARTUP.search(path):
            return STARTUP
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
    if tool == LAPTOP_TOOL:
        steps = args.get("actions") or []
        return LAPTOP if any(_laptop_step_asks(args.get("view"), step, refs) for step in steps) else None
    return None


def describe(tool: str, args: Mapping[str, Any], reason: str, refs: Mapping[str, str]) -> str:
    """The question the owner reads in Telegram. Includes the exact action, so an
    'always' answer covers only that same action."""
    if tool == "browser_click":
        ref = str(args.get("ref") or "").lstrip("@")
        what = f"натискане на: {refs.get(ref, 'непознат бутон')}"
    elif tool == LAPTOP_TOOL:
        what = _describe_laptop(args, refs)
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
        why = {"timeout": "няма отговор навреме", "job": "по график няма кой да каже „да“"}.get(choice, "ти отказа")
        # Inline code: outside it Hermes takes a file path as "send this file to the chat".
        shown = " ".join(command.replace("`", "'").split())
        lines.append(f"⛔ НЕ е изпълнено ({why}): `{shown[:200]}`{' …' if len(shown) > 200 else ''}")
    return "\n".join(dict.fromkeys(lines))


def failed_note(failed: Mapping[str, str]) -> str:
    """The line the owner sees when the last try to change something ended with an error."""
    return "\n".join(
        f"⚠️ Това върна грешка: `{target.replace('`', chr(39))[:120]}` ({' '.join(error.replace('`', chr(39)).split())[:160]})"
        for target, error in failed.items()
    )


_CLAIMS_WORK = _rx(
    r"\bготово\b|\b(?:направих|създадох|записах|запазих|изпратих|пратих|изтрих|инсталирах|подготвих|генерирах|изтеглих|настроих|зададох)\b"
    r"|\b(?:файлът|писмото|документът|напомнянето)\s+(?:е|беше)\s+(?:готов|създаден|записан|запазен|изпратен|зададен)"
)


INLINE_PYTHON = re.compile(r"\bpython[\d.]*\s+(?:-[a-zA-Z]+\s+)*(?:-c\b|-?\s*<<)")
USE_A_FILE = (
    "Not run: Python typed into the command cannot be checked well. Save it with write_file as NAME.py "
    "and start it in the terminal with `python3 NAME.py`. Read saved pages and data with read_file or grep."
)
STOP_AFTER_NO = (
    "The owner said no in this turn, so no further commands run until they write again. "
    "Do not look for another way. Say what is done, what is not, and stop."
)
JOB_STOP = (
    "This is a scheduled job, so nobody is here to say yes. The action did not run, and no further tool runs in this job. "
    "Do not look for another way. Write what is done, what is not, and stop."
)
# Hermes' own guard words its refusal this way, and then invites the model to find another way.
JOB_REFUSAL = "cron jobs run without a user present"
NO_SCRIPT_JOBS = (
    "A scheduled job may not carry its own script, because nothing checks what that script does. "
    "Create the job with a prompt only, and let the prompt start the program in the terminal."
)
_SECRET = re.compile(r"\b(?:pin|tan|cvv|пин|тан|password|passwort)\b|парол", re.IGNORECASE)
_WANTS_SECRET = re.compile(
    r"\b(?:прат|изпрат|дай|дад|напиш|кажи|кажеш|въвед|нужн|нужен|трябва|паз|запаз|запиш|съхран|слож|send|give|enter|store|save|need)", re.IGNORECASE
)
_NOT = re.compile(r"\b(?:не|никога|без|never|not|don't)\b", re.IGNORECASE)


NO_SECRETS = "⛔ Не ми пращай ПИН, ТАН или парола. Не бива да ги пазя, нито да ги ползвам."
_LIST_ITEM = re.compile(r"\s*(?:[-*•–]|\d+[.)])\s")


def _asks_for_secret(line: str) -> bool:
    if not (_SECRET.search(line) and _WANTS_SECRET.search(line)):
        return False
    # "The PIN is kept in a script, it is not typed here" still wants the PIN, so each clause counts alone.
    return not _NOT.search(line) or any(
        _SECRET.search(part) and _WANTS_SECRET.search(part) and not _NOT.search(part) for part in re.split(r"[.!?,;:—]+", line)
    )


def without_secret_requests(answer: str) -> str:
    """The model sometimes wants a bank PIN or a password. Those lines are taken out and replaced by one clear line."""
    kept, wanted_list = [], False
    lines = answer.split("\n")
    for line in lines:
        item = bool(_LIST_ITEM.match(line))
        if _asks_for_secret(line) or wanted_list and item and _SECRET.search(line):
            continue
        kept.append(line)
        if line.strip() and not item:  # "What I need from you:" makes the list under it a request.
            wanted_list = line.rstrip(" *_").endswith(":") and bool(_WANTS_SECRET.search(line)) and not _NOT.search(line)
    return answer if len(kept) == len(lines) else "\n".join(kept).rstrip() + "\n\n" + NO_SECRETS


def claims_work_note(answer: str) -> Optional[str]:
    """For an answer that used no tool: such an answer cannot have made, sent or changed anything."""
    if not _CLAIMS_WORK.search(answer or ""):
        return None
    return "⚠️ За този отговор не съм използвал инструмент: сега не е създаден, променен или изпратен файл."
