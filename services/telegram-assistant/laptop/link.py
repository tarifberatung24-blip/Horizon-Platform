"""Runs on the server for each SSH connection from the laptop, as the only command its key may start.

The laptop connects its desktop driver to this program's stdin and stdout. The assistant reaches it
through a socket that only its own user can open. One assistant connection per laptop connection: when
it ends, this ends too and the laptop reconnects with a fresh driver.

"backup" is the only other thing the key can ask for: the daily copy of what the assistant learned.
"""

from __future__ import annotations

import os
import select
import shutil
import signal
import socket
import sys
from pathlib import Path

SOCKET = Path(os.environ.get("LAPTOP_SOCKET", "/run/laptop-link/laptop.sock"))

BACKUP = Path(os.environ.get("LAPTOP_BACKUP", "/var/lib/laptop-link/learned.tar.gz"))


def _stop_previous(pid_file: Path) -> None:
    """After the laptop slept, its old connection can still look alive and would swallow the calls."""
    try:
        pid = int(pid_file.read_text())
        if str(Path(__file__).name) in Path(f"/proc/{pid}/cmdline").read_text():
            os.kill(pid, signal.SIGTERM)
    except (OSError, ValueError):
        pass
    pid_file.write_text(str(os.getpid()))


def main() -> None:
    if os.environ.get("SSH_ORIGINAL_COMMAND") == "backup":
        with BACKUP.open("rb") as backup:
            shutil.copyfileobj(backup, sys.stdout.buffer)
        return
    _stop_previous(SOCKET.with_suffix(".pid"))
    SOCKET.unlink(missing_ok=True)
    server = socket.socket(socket.AF_UNIX, socket.SOCK_STREAM)
    server.bind(str(SOCKET))
    os.chmod(SOCKET, 0o660)
    server.listen(1)
    inode = SOCKET.stat().st_ino
    laptop_in, laptop_out = sys.stdin.fileno(), sys.stdout.fileno()
    try:
        # Input before the assistant connects can only be the laptop hanging up.
        ready, _, _ = select.select([server, laptop_in], [], [])
        if server not in ready:
            return
        assistant, _ = server.accept()
        while True:
            ready, _, _ = select.select([assistant, laptop_in], [], [])
            for source in ready:
                data = assistant.recv(65536) if source is assistant else os.read(laptop_in, 65536)
                if not data:
                    return
                if source is assistant:
                    while data:
                        data = data[os.write(laptop_out, data):]
                else:
                    assistant.sendall(data)
    finally:
        if SOCKET.exists() and SOCKET.stat().st_ino == inode:
            SOCKET.unlink()


if __name__ == "__main__":
    main()
