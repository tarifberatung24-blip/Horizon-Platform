"""Small changes to each request before it goes to the model.

Less randomness, because the strongly compressed model sometimes breaks Bulgarian words.

It also keeps a task alive when the model thought but wrote nothing. Hermes then sends the
unfinished answer back for the model to continue. colibri refuses that together with tools
(HTTP 400), and the owner gets only an error. So the request ends with a short instruction instead.
"""

from __future__ import annotations

from typing import Any, Optional

_THOUGHT_CHARS = 1500
_SAMPLING = {"temperature": 0.6, "top_p": 0.9}


def prepare(request: Optional[dict[str, Any]] = None, **_: Any) -> Optional[dict[str, Any]]:
    if not request:
        return None
    changed = {**_SAMPLING, **request}
    messages = request.get("messages")
    if isinstance(messages, list) and messages and _is_unfinished(messages[-1]):
        changed["messages"] = _ask_to_go_on(messages)
    return {"request": changed}


def _is_unfinished(message: dict[str, Any]) -> bool:
    return message.get("role") == "assistant" and not message.get("tool_calls")


def _ask_to_go_on(messages: list[dict[str, Any]]) -> list[dict[str, Any]]:
    messages, thoughts = list(messages), []
    while messages and _is_unfinished(messages[-1]):
        last = messages.pop()
        thoughts.insert(0, str(last.get("reasoning_content") or last.get("reasoning") or last.get("content") or ""))
    thought = "\n".join(filter(None, thoughts))[-_THOUGHT_CHARS:]
    nudge = "[System: you stopped after thinking and the owner has received nothing. Now call the next tool, or write the answer.]"
    return [*messages, {"role": "user", "content": f"{nudge}\n[Your last thoughts: {thought}]" if thought else nudge}]
