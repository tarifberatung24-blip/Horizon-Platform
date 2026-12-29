"""What happens when the owner writes while a task is running.

Hermes adds the message to the task, says so in English, and leaves "stop" to the model.
Here the note is in Bulgarian, and a plain "спри" stops the task at once, like /stop.
"""

from __future__ import annotations

import dataclasses
import re
from typing import Any

_STOP = re.compile(r"\s*(?:спри|спрете|стоп|стига|stop|stopp|halt)(?:\s+(?:веднага|сега|задачата|работата))?\s*[.!]*\s*", re.IGNORECASE)
_HERMES_REPLIES = {
    "gateway.stop.stopped": "⏹️ Спрях. Можем да продължим оттук, когато кажеш.",
    "gateway.stop.stopped_pending": "⏹️ Спрях, преди да съм започнал.",
    "gateway.stop.no_active": "Сега няма задача, която да спра.",
}
RECEIVED = "⏩ Получих го, докато работя. Ще го взема предвид."


def is_stop(text: Any) -> bool:
    return bool(_STOP.fullmatch(str(text or "")))


def install(gateway: Any) -> None:
    """Runs at every message; each chat connection is changed once, before its first task starts."""
    from agent.i18n import _load_catalog

    # Hermes has no Bulgarian. Its texts for "stop" are replaced in the catalog it keeps in memory.
    _load_catalog("en").update(_HERMES_REPLIES)
    for adapter in list(gateway.adapters.values()):
        if getattr(adapter, "_assistant_busy", False):
            continue
        adapter._assistant_busy = True
        adapter.set_busy_session_handler(_handler(adapter, gateway._handle_active_session_busy_message))


def _handler(adapter: Any, hermes_handler: Any) -> Any:
    async def on_message_during_a_task(event: Any, session_key: str) -> bool:
        if is_stop(event.text):
            await adapter.handle_message(dataclasses.replace(event, text="/stop"))
            return True
        handled = await hermes_handler(event, session_key)
        if handled and not getattr(event, "internal", False):
            await adapter.send(event.source.chat_id, RECEIVED)
        return handled

    return on_message_during_a_task
