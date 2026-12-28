"""Test only: lets run_e2e.py see which tools really ran and when a turn is over."""

import os
import time


def _write(text: str) -> None:
    with open(os.environ["TURN_LOG"], "a", encoding="utf-8") as f:
        f.write(f"{time.strftime('%H:%M:%S')} {text}\n")


def register(ctx) -> None:
    ctx.register_hook("post_tool_call", lambda tool_name="", args=None, status="", **_: _write(f"TOOL {tool_name} {status} {args}"))
    ctx.register_hook("on_session_end", lambda **_: _write("DONE_MARK"))
