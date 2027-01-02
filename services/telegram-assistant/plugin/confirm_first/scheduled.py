"""Keeps the chat asking after a scheduled job has run.

Hermes 0.19.0 marks a scheduled run with HERMES_CRON_SESSION in the process environment and never removes the mark.
In the gateway every later chat answer then counts as a scheduled run too, so no approval card is shown and the
action is refused. A chat answer has its platform set and a scheduled run has it empty, which tells them apart.
"""

from __future__ import annotations


def keep_cards_after_jobs() -> None:
    from gateway.session_context import get_session_env
    from tools import approval

    flag_set = approval.env_var_enabled

    def env_var_enabled(name: str, *args: str) -> bool:
        if name == "HERMES_CRON_SESSION" and get_session_env("HERMES_SESSION_PLATFORM", ""):
            return False
        return flag_set(name, *args)

    approval.env_var_enabled = env_var_enabled
