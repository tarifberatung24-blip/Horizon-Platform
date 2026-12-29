"""The owner writes "Научи се да ..." and the assistant learns it for good.

Hermes already stores skills. This adds what a small model leaves out on its own: a fixed way to
research, try and save, and one line under the answer that says what was really saved, written by
code so the assistant cannot claim it learned something it did not.
"""

from __future__ import annotations

import json
import re
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any, Optional

_REQUEST = re.compile(r"\b(?:научи\s+се|научете\s+се|научи\s+(?:го|това|ново)|ново\s+умение)\b", re.IGNORECASE)
_TRIES = re.compile(r"^(?:terminal|execute_code|process|cronjob|web_|browser_|mcp__laptop__)")

_MAX_OPEN = 50
_WARN_AT, _STOP_AT = 30, 42  # A lesson that worked with the real model took 12 steps, one that failed took all 90.
ENOUGH = (
    "Not run: this lesson has taken too many steps. If a way already worked, save it now with skill_manage and answer. "
    "If not, save nothing and tell the owner what you tried and what stopped you. Maybe the example asks for data that does not exist."
)

# Hermes puts the real folder in place of this when it shows a skill, so a skill still works after the server moves.
SKILL_DIR = "${HERMES_SKILL_DIR}"
_PROGRAM = re.compile(r"\b(?:python[\d.]*|bash|sh|node)[ \t]+(?:-\w+[ \t]+)*[\"']?([^\s\"'`]+\.(?:py|sh|js))\b")
LOAD_FIRST = "Not run: the terminal does not know HERMES_SKILL_DIR. Load the skill with skill_view, which shows the real path, and use that."


def _skill_text(tool: str, args: dict[str, Any]) -> str:
    """The new SKILL.md text in this call, or nothing when it saves something else."""
    if tool != "skill_manage" or args.get("action") not in {"create", "edit", "patch"} or args.get("file_path") not in (None, "", "SKILL.md"):
        return ""
    return str(args.get("content") or args.get("new_string") or "")


# Chinese, Japanese or Korean letters, letters that Russian has and Bulgarian not, or Latin and Cyrillic letters inside one word: slips of this model.
_ODD = re.compile(r"[\u3040-\u30ff\u3400-\u9fff\uac00-\ud7af]+|\w*(?:[а-я][a-z]|[a-z][а-я]|[ыэё])\w*", re.IGNORECASE)


def programs_outside(tool: str, args: dict[str, Any]) -> Optional[str]:
    """Why this skill is not saved: it starts a program from the work folder, which the owner may move or delete."""
    text = _skill_text(tool, args)
    inside = (f"{SKILL_DIR}/", f"/{args.get('name')}/scripts/")
    lines = [line.strip()[:200] for line in text.split("\n") if any(not any(part in path for part in inside) for path in _PROGRAM.findall(line))]
    if not lines:
        return None
    return ("Not saved: these lines start a program outside the skill:\n" + "\n".join(dict.fromkeys(lines)) + "\nWrite the command in every "
            f"one of them, examples too, as `python3 {SKILL_DIR}/scripts/NAME.py` and save again. Then put the program there with skill_manage "
            'action="write_file", file_path="scripts/NAME.py".')


def missing_programs(names: list[str], folder: Path) -> list[str]:
    """Programs that these saved skills start but do not have."""
    missing = []
    for file in folder.rglob("SKILL.md"):
        if file.parent.name in names:
            for path in _PROGRAM.findall(file.read_text(encoding="utf-8", errors="replace")):
                if path.startswith(f"{SKILL_DIR}/") and not (file.parent / path.removeprefix(f"{SKILL_DIR}/")).is_file():
                    missing.append(Path(path).name)
    return list(dict.fromkeys(missing))


INSTRUCTIONS = """[The owner is teaching you a new skill. This is work to finish now, not a question to answer.]
Do it in this order:
1. Read your skill list. If a skill for this exists, load it with skill_view and improve it instead of making a second one.
2. Research how it is really done: web_search, then open the best page itself. Look for a free way without an account.
   Prefer a public API or a Python package. You may install packages with `pip install NAME`; they stay installed.
3. Make it work with a real example. Save Python with write_file and start it with `python3 FILE.py`: execute_code
   and inline Python in the terminal (`python3 -c`, `python3 <<EOF`) do not run.
   Take the owner's example, or choose a common one whose answer surely exists. If a try fails, read the error
   and try another way, up to 5 different ways. Check the result itself: open the file, or compare the number with a second,
   independent source. Check also what the number means: which unit is which, per what, and in which direction. "1 A = 2 B" is not "1 B = 2 A".
   A short code or name in a source counts only after you read what it stands for. If two sources differ, only the official one counts.
   Learn what the owner asked for. A side question gets at most 3 tries, then write "not covered" in the skill.
   A letter or document contains only what its purpose needs and what the owner gave: no extra demands, fallback clauses,
   offers or questions. Offer those in the chat instead.
4. Only after it worked, save it with skill_manage action="create":
   - name: short, lowercase latin letters and hyphens.
   - content: front matter with name and description. The description is in Bulgarian, at most 60 characters, and uses the
     words the owner would write when asking for it.
   - then: when to use it, the exact commands that worked, what the owner has to give each time, what failed and why,
     how to check the result, and how to send the file if there is one. Write the steps for any input, not only for this example.
   - only facts you saw in a source or in a result, with the link of the source. What you did not check
     does not go in: no weekday, limit or cause that you only suppose.
   - no install step: packages you installed stay installed.
   - every program goes into the skill: skill_manage action="write_file", file_path="scripts/NAME.py". It takes its input as
     arguments. In the skill write its command as `python3 ${HERMES_SKILL_DIR}/scripts/NAME.py`, never the path in your work folder.
5. Load the saved skill with skill_view, which shows the real path, and run it once more exactly as it says, with a different input.
6. Answer only in Bulgarian, short: what you can do now, the real result of the try, one example of what the owner can write next
   time, and what it cannot do.
If it did not work, do not save anything. Say what you tried, what exactly stopped you, and what you would need from the owner.
If it needs an account, a key or money, stop and say so. Never ask for, store or use a PIN, TAN, password or bank
login, not even in a script on this machine. If the owner refuses a step, do not try another way."""


_FRONT = re.compile(r"\A---\s*\n(.*?)\n---", re.DOTALL)
_WORD = re.compile(r"[^\W\d_]{4,}")
# Words in almost every request, so they say nothing about which skill fits.
_COMMON = {"напр", "иска", "моля", "кажи", "тряб", "може", "прат", "изпр", "кога", "колк", "какв", "коят", "койт", "коет", "това",
           "този", "тази", "файл", "твоя", "моят", "беше", "with", "from", "when", "this", "that", "skil", "name", "desc"}


def _stems(text: str) -> set[str]:
    return {word[:4] for word in _WORD.findall(text.lower())} - _COMMON


def fitting_skills(message: Any, folder: Path) -> list[str]:
    """Saved skills whose name or description shares at least two words with the request, best first."""
    asked = _stems(str(message or "")[:2000])
    if len(asked) < 2 or not folder.is_dir():
        return []
    scores = []
    for file in folder.rglob("SKILL.md"):
        front = _FRONT.match(file.read_text(encoding="utf-8", errors="replace"))
        shared = len(asked & _stems(f"{file.parent.name} {front.group(1) if front else ''}"))
        if shared >= 2:
            scores.append((-shared, file.parent.name))
    return [name for _, name in sorted(scores)[:3]]


def use_skill_hint(names: list[str]) -> str:
    calls = " or ".join(f'skill_view(name="{name}")' for name in names)
    return (f"[Your saved skills that may fit this request: {', '.join(names)}. If one fits, first call {calls} and then really do "
            "its steps with your tools. Nothing exists or is sent until a tool has done it, so do not answer that it is ready before that.]")


@dataclass
class _Lesson:
    taught: bool = True  # False: the owner asked for something else, but a skill can be saved then too.
    saved: list[str] = field(default_factory=list)
    worked_after_save: bool = False
    steps: int = 0
    told_odd: bool = False


class Lessons:
    """What really happened in each conversation that is learning something right now."""

    def __init__(self) -> None:
        self._open: dict[str, _Lesson] = {}

    def start(self, session_id: str, message: Any) -> Optional[str]:
        taught = bool(_REQUEST.search(str(message or "")[:400]))
        self._open.pop(session_id, None)
        self._open[session_id] = _Lesson(taught)
        while len(self._open) > _MAX_OPEN:
            self._open.pop(next(iter(self._open)))
        return INSTRUCTIONS if taught else None

    def step(self, session_id: str, tool: str) -> Optional[str]:
        """Counts the steps of a lesson. Returns why this one does not run, once the lesson takes too long."""
        lesson = self._open.get(session_id)
        if lesson is None or not lesson.taught:
            return None
        lesson.steps += 1
        if lesson.steps == _WARN_AT:
            return ENOUGH
        return ENOUGH if lesson.steps > _STOP_AT and not tool.startswith("skill") else None

    def odd_letters(self, session_id: str, tool: str, args: dict[str, Any]) -> Optional[str]:
        """Sends a skill with broken words back, once per lesson."""
        lesson = self._open.get(session_id)
        odd = list(dict.fromkeys(_ODD.findall(_skill_text(tool, args))))
        if lesson is None or lesson.told_odd or not odd:
            return None
        lesson.told_odd = True
        return f"Not saved: the text has words with wrong letters: {', '.join(odd[:10])}. Correct them, check the other Bulgarian words too, and save again."

    def saw(self, session_id: str, tool: str, args: dict[str, Any], result: Any) -> None:
        lesson = self._open.get(session_id)
        if lesson is None:
            return
        if tool == "skill_manage" and args.get("action") in {"create", "edit", "patch", "write_file"}:
            name = str(args.get("name") or "")
            if _succeeded(result):
                changed = f"{args.get('old_string')}\n{args.get('new_string')}"
                only_words = args["action"] == "patch" and _skill_text(tool, args) and not re.search(r"`|\bcurl\b|\.(?:py|sh|js)\b", changed)
                if not only_words:
                    lesson.worked_after_save = False
                if name not in lesson.saved:
                    lesson.saved.append(name)
        elif _TRIES.match(tool) and lesson.saved:
            # The last run counts: a skill that worked once and then failed is not proven.
            lesson.worked_after_save = error_in(result) is None

    def finish(self, session_id: str, folder: Optional[Path] = None) -> Optional[str]:
        lesson = self._open.pop(session_id, None)
        if lesson is None:
            return None
        if not lesson.saved:
            return "⚠️ Не съм запазил ново умение." if lesson.taught else None
        names = ", ".join(f"`{name}`" for name in lesson.saved)
        missing = missing_programs(lesson.saved, folder) if folder else []
        if missing:
            return f"🧠 Запазено умение: {names}\n⚠️ Непълно е, липсва програмата: {', '.join(missing)}"
        return f"🧠 Запазено умение: {names}" + (
            "" if lesson.worked_after_save else "\n⚠️ Не съм го пробвал успешно, след като го запазих."
        )


def error_in(result: Any) -> Optional[str]:
    """What went wrong in a tool result, or None. Hermes gives results as JSON text."""
    try:
        data = json.loads(result)
        error = data.get("error")
        code = data.get("exit_code")
    except (TypeError, ValueError, AttributeError):
        return None
    if error:
        return str(error)
    return f"exit code {code}" if code not in (None, 0) else None


def _succeeded(result: Any) -> bool:
    try:
        return bool(json.loads(result).get("success"))
    except (TypeError, ValueError, AttributeError):
        return False
