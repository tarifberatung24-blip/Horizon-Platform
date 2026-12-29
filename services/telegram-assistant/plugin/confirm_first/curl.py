"""Decides whether every curl call in a shell text only reads. Whatever is not surely reading makes the owner decide."""

from __future__ import annotations

import re

_TOKEN = re.compile(
    r"""(?P<space>\s+)|(?P<operator>[;|&()<>]+)|(?P<word>(?:'[^']*'|"(?:\\.|[^"\\])*"|\\.|[^\s;|&()<>'"\\])+)|(?P<open>.)""", re.DOTALL
)
_PIECE = re.compile(r"""'[^']*'|"(?:\\.|[^"\\])*"|\\.|[^'"\\]+""", re.DOTALL)
_REDIRECTS = {">", ">>", "<", ">&", "&>", "&>>", "<<<"}
_ONE_WORD = "\0"  # Marks a word with a variable in double quotes: its text is open, but it stays one word.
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
    skip = reads_list = False
    for token in _TOKEN.finditer(text):
        raw = token.group()
        if token["space"]:
            if "\n" in raw:
                call, reads_list = None, False
        elif token["operator"]:
            if "<" not in raw and ">" not in raw:
                call, reads_list = None, False
            elif raw not in _REDIRECTS:
                return None
            else:
                skip = True  # The next word is the file, not an option or its value.
        elif token["open"] or raw.startswith("#"):
            return None
        else:
            value, certain = _value(raw)
            if value is None:
                return None
            if skip:
                skip = False
            elif call is not None:
                if certain is None:
                    return None
                call.append(value if certain else _ONE_WORD + value)
            elif raw.rpartition("/")[2].startswith("curl"):
                if reads_list:  # xargs adds options that are not in the text.
                    return None
                call = []
                calls.append(call)
            elif "curl" in value:
                if before == "-c" and re.search(r"\s", value):  # bash -c "curl ..."
                    inner = _calls(value)
                    if inner is None:
                        return None
                    calls += inner
                elif not _PLAIN_NAME.fullmatch(value) or value.rpartition("/")[2].startswith("curl"):
                    return None
            reads_list = reads_list or value in {"xargs", "parallel"}
            before = value
    return calls


def _value(raw: str) -> tuple[str | None, bool | None]:
    """The word without its quotes, and whether the shell passes on exactly that (True), one word with an open part
    (False), or something else (None). The word itself is None when it can run a command."""
    value: str = ""
    certain: bool | None = True
    pieces = _PIECE.findall(raw)
    for piece, after in zip(pieces, [*pieces[1:], ""]):
        if piece[0] == "'":
            value += piece[1:-1]
            continue
        quoted = piece[0] == '"'
        if quoted and not re.search(r"[$`]", piece) and set(re.findall(r"\\(.)", piece, re.DOTALL)) & set("ntr") and not re.search(r"\\[^ntr]", piece):
            value += piece[1:-1]  # In double quotes the shell keeps \n, \t and \r as they are: -w "%{http_code}\n".
            continue
        if quoted and "\\" not in piece and "$" in piece and not re.search(r"\$@|\[@\]|\$\{@", piece):
            certain = False if certain is not None else None
        elif not quoted and piece.startswith("~/") and not value and not re.search(r"[${}]", piece):
            certain = False if certain is not None else None
        elif piece[0] == "\\" or any(sign in piece for sign in ("\\", "$") + (() if quoted else ("{", "}", "~"))):
            certain = None
        if "`" in piece or "$(" in piece or not quoted and piece[-1] == "$":
            return None, False  # "$" before "(" or before a quote, or a backtick.
        value += re.sub(r"\\(.)", r"\1", piece[1:-1] if quoted else piece, flags=re.DOTALL)
    return value, certain


def _reads(words: list[str]) -> bool:
    rest = iter(words)
    for word in rest:
        if word.startswith(_ONE_WORD):
            word = word[1:]
            if word[:1] in {"", "-", "$"}:  # It can turn out to be an option.
                return False
        if word.startswith("--"):
            if word[2:] in _LONG_WITH_VALUE:
                if _from_a_file(word[2:], next(rest, "")):
                    return False
            elif word[2:] not in _LONG:
                return False
        elif word.startswith("-") and word != "-":
            for position, letter in enumerate(word[1:], 2):
                if letter in _SHORT_WITH_VALUE:
                    if _from_a_file(letter, word[position:] or next(rest, "")):
                        return False
                    break
                if letter not in _SHORT:
                    return False
    return True


def _from_a_file(option: str, value: str) -> bool:
    """curl -H @FILE sends the lines of that file."""
    return option in {"H", "header"} and value.removeprefix(_ONE_WORD)[:1] in {"@", "$"}
