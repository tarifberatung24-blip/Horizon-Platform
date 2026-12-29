"""Decides whether every curl call in a shell text only reads. Whatever is not surely reading makes the owner decide."""

from __future__ import annotations

import re

_TOKEN = re.compile(
    r"""(?P<space>\s+)|(?P<operator>[;|&()<>]+)|(?P<word>(?:'[^']*'|"(?:\\.|[^"\\])*"|\\.|[^\s;|&()<>'"\\])+)|(?P<open>.)""", re.DOTALL
)
_PIECE = re.compile(r"""'[^']*'|"(?:\\.|[^"\\])*"|\\.|[^'"\\]+""", re.DOTALL)
_REDIRECTS = {">", ">>", "<", ">&", "&>", "&>>", "<<<"}
_PLAIN_NAME = re.compile(r"[\w./:+-]+")
_SHORT = set("sSfLkiIvgNOJR#0146")
_SHORT_WITH_VALUE = set("oHAmebcruw")
_LONG = {
    "silent", "show-error", "fail", "fail-with-body", "location", "compressed", "insecure", "include", "head", "verbose", "get", "globoff",
    "remote-name", "create-dirs", "http1.1", "http2", "ipv4", "ipv6", "tlsv1.2", "no-progress-meter", "progress-bar", "retry-all-errors",
}
_LONG_WITH_VALUE = {
    "output", "header", "user-agent", "max-time", "connect-timeout", "retry", "retry-delay", "retry-max-time", "referer", "cookie",
    "cookie-jar", "range", "write-out", "url",
}


def mentions_curl(text: str) -> bool:
    return "curl" in re.sub(r"\\\n|['\"\\]", "", text)


def only_reads(text: str) -> bool:
    calls = _calls(text.replace("\\\n", ""))
    return calls is not None and all(_reads(call) for call in calls)


def _calls(text: str) -> list[list[str]] | None:
    """The words after each curl, or None when the text cannot be read with certainty."""
    calls: list[list[str]] = []
    call: list[str] | None = None
    before = ""
    for token in _TOKEN.finditer(text):
        raw = token.group()
        if token["space"]:
            if "\n" in raw:
                call = None
        elif token["operator"]:
            if "<" not in raw and ">" not in raw:
                call = None
            elif raw not in _REDIRECTS:
                return None
        elif token["open"] or raw.startswith("#"):
            return None
        else:
            value, certain = _value(raw)
            if value is None:
                return None
            if call is not None:
                if not certain:
                    return None
                call.append(value)
            elif raw.rpartition("/")[2] == "curl":
                call = []
                calls.append(call)
            elif "curl" in value:
                if before == "-c" and re.search(r"\s", value):  # bash -c "curl ..."
                    inner = _calls(value)
                    if inner is None:
                        return None
                    calls += inner
                elif not _PLAIN_NAME.fullmatch(value) or value.rpartition("/")[2] == "curl":
                    return None
            before = value
    return calls


def _value(raw: str) -> tuple[str | None, bool]:
    """The word without its quotes, and whether the shell passes on exactly that. None when it can run a command itself."""
    value, certain = "", True
    pieces = _PIECE.findall(raw)
    for piece, after in zip(pieces, [*pieces[1:], ""]):
        if piece[0] == "'":
            value += piece[1:-1]
            continue
        quoted = piece[0] == '"'
        if piece[0] == "\\" or any(sign in piece for sign in ("\\", "$") + (() if quoted else ("{", "}", "~"))):
            certain = False
        if "`" in piece or "$(" in piece or not quoted and piece[-1] == "$":
            return None, False  # "$" before "(" or before a quote, or a backtick.
        value += re.sub(r"\\(.)", r"\1", piece[1:-1] if quoted else piece, flags=re.DOTALL)
    return value, certain


def _reads(words: list[str]) -> bool:
    rest = iter(words)
    for word in rest:
        if word.startswith("--"):
            if word[2:] in _LONG_WITH_VALUE:
                next(rest, None)
            elif word[2:] not in _LONG:
                return False
        elif word.startswith("-") and word != "-":
            for position, letter in enumerate(word[1:], 2):
                if letter in _SHORT_WITH_VALUE:
                    if position == len(word):
                        next(rest, None)
                    break
                if letter not in _SHORT:
                    return False
    return True
