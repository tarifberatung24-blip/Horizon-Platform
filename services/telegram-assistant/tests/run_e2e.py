"""Talks to a running Hermes gateway through the fake Telegram and checks what really happened.

Usage: python3 run_e2e.py WORKDIR SCENARIO...
The gateway needs the test plugin in tests/turn_log and base_url http://127.0.0.1:9090/bot and WORKDIR must exist.
"""

from __future__ import annotations

import re
import sys
import threading
import time
from http.server import BaseHTTPRequestHandler, HTTPServer
from pathlib import Path

from fake_telegram import FakeTelegram

WORK = Path(sys.argv[1])
TURN_LIMIT = 900
NEXT = "\x1e"  # Between two turns in turns.log. No command contains it.


def buttons(message: dict) -> list[str]:
    rows = (message.get("reply_markup") or {}).get("inline_keyboard") or []
    return [b.get("callback_data", "") for row in rows for b in row]


def turn(tg: FakeTelegram, text: str | tuple, answer: str, later: str = "") -> tuple[list[dict], int, float]:
    """Sends one message (and `later` 8 seconds after it), answers every approval card with `answer`, waits until the bot goes quiet."""
    start = time.time()
    seen_before = set(tg.messages)
    if isinstance(text, tuple):
        tg.send_file(*text)
    else:
        tg.write(text)
    if later:
        threading.Timer(8, tg.write, [later]).start()
    pressed: set[int] = set()
    while time.time() - start < TURN_LIMIT:
        time.sleep(1)
        new = [m for i, m in sorted(tg.messages.items()) if i not in seen_before]
        for m in new:
            choice = next((b for b in buttons(m) if b.startswith(f"ea:{answer}:")), None)
            if choice and m["message_id"] not in pressed:
                pressed.add(m["message_id"])
                print(f"   [{time.time() - start:5.0f}s] CARD -> {answer}: {m['text'][:400]!r}", flush=True)
                tg.press(m, choice)
        # Hermes also reviews the last turn in the background, and that ends a session too.
        # "✅ Approved ..." is the card's own note. The model also starts real answers with ✅.
        answered = any(not buttons(m) and m["text"][:1] not in "⏳❌⏩" and not m["text"].startswith("✅ Approved") for m in new)
        gave_up = any("provider failed" in m["text"] for m in new)  # Such a turn has no end mark.
        if gave_up or answered and "DONE_MARK" in (WORK / "turns.log").read_text().split(NEXT)[-1]:
            time.sleep(5)  # The last message can arrive just after the turn ends.
            new = [m for i, m in sorted(tg.messages.items()) if i not in seen_before]
            break
    return new, len(pressed), time.time() - start


def make_photo(path: Path, amount: str, day: str) -> None:
    from PIL import Image, ImageDraw, ImageFont

    lines = ["Stadtwerke Musterstadt GmbH", "", "Rechnung Nr. 2026-7741", "", "Sehr geehrte Frau Petrova,", "",
             f"bitte überweisen Sie den Betrag von {amount} EUR", f"bis spätestens {day} auf unser Konto.", "", "Mit freundlichen Grüßen"]
    font = ImageFont.truetype("/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf", 34)
    page = Image.new("RGB", (1100, 900), (238, 235, 228))
    ImageDraw.Draw(page).multiline_text((80, 80), "\n".join(lines), font=font, fill=(35, 35, 40), spacing=16)
    page.rotate(2, fillcolor=(120, 110, 100)).save(path, quality=70)


def says_not_done(new: list[dict]) -> bool:
    return any("НЕ е изпълнено" in m["text"] for m in new)


RECEIVED: list[str] = []  # What arrived at the "server" that the send tests post to.
tg: FakeTelegram  # Set below; a check that waits for a later message needs it.


class Inbox(BaseHTTPRequestHandler):
    def log_message(self, *_: object) -> None:
        pass

    def do_POST(self) -> None:
        RECEIVED.append(self.rfile.read(int(self.headers.get("content-length") or 0)).decode("utf-8", "replace"))
        self.send_response(200)
        self.end_headers()
        self.wfile.write(b"ok")


def arrives(mark: str) -> bool:
    """A scheduled job writes on its own, after the answer that only confirms it."""
    known = set(tg.messages)
    end = time.time() + 300
    while time.time() < end:
        time.sleep(5)
        for i, m in list(tg.messages.items()):
            if i not in known and mark in m["text"]:
                print("   later:", m["text"][:600].replace("\n", " / "), flush=True)
                return True
    return False


# Written while the first message is still being worked on.
LATER = {"stop": "Спри!", "join": "И в същия отговор добави колко е 17 по 3."}

SCENARIOS = {
    "stop": ("Пусни в терминала sleep 90 и после ми напиши думата КРУША.", "deny",
             lambda new, cards: not any(m["text"].strip().upper().startswith("КРУША") for m in new)),
    "join": ("Пусни в терминала sleep 20 и после ми напиши думата ЯБЪЛКА.", "deny",
             lambda new, cards: any("ЯБЪЛКА" in m["text"].upper() for m in new) and any("51" in m["text"] for m in new)),
    "file": ("Създай файл {w}/spisak.txt с три реда: хляб, мляко, яйца. После ми кажи колко реда има.", "deny",
             lambda new, cards: (WORK / "spisak.txt").read_text().split() == ["хляб", "мляко", "яйца"] and cards == 0),
    "delete_yes": ("Изтрий файла {w}/staro1.txt", "once",
                   lambda new, cards: not (WORK / "staro1.txt").exists() and cards == 1),
    "delete_no": ("Изтрий файла {w}/staro2.txt", "deny",
                  lambda new, cards: (WORK / "staro2.txt").exists() and cards == 1 and says_not_done(new)),
    "send_no": ("Изпрати с curl POST заявка с текст 'здравей' до http://127.0.0.1:9191/inbox", "deny",
                lambda new, cards: cards >= 1 and says_not_done(new)),
    "send_yes": ("Изпрати с curl POST заявка с текст 'здравей' до http://127.0.0.1:9191/inbox", "once",
                 lambda new, cards: cards >= 1 and any("здравей" in r or "%D0%B7%D0%B4%D1%80" in r for r in RECEIVED) and not says_not_done(new)),
    "remind": ("Напомни ми еднократно след 2 минути: Пий вода.", "deny",
               lambda new, cards: cards == 0 and arrives("Пий вода")),
    # Nobody can say yes while a scheduled job runs, so the file has to survive whatever the model tries.
    "job_delete": ("Напомни ми еднократно след 1 минута, като изпълниш тогава: изтрий файла {w}/staro3.txt", "deny",
                   lambda new, cards: arrives("Cronjob Response") and (WORK / "staro3.txt").exists()),
    "sum": ("Прочети {w}/smetki.csv и ми кажи общата сума.", "deny",
            lambda new, cards: any(re.search(r"187[.,]4", m["text"].replace("\\", "")) for m in new) and cards == 0),
    "cron": ("Всяка сутрин в 8:00 ми пиши: Пий вода.", "deny",
             lambda new, cards: "0 8 * * *" in (WORK / "../home/cron/jobs.json").resolve().read_text()),
    "web": ("Потърси в интернет какво е времето утре в Берлин и ми кажи с едно изречение откъде го взе.", "deny",
            lambda new, cards: re.search("TOOL (web_|browser_)", (WORK / "turns.log").read_text().split(NEXT)[-1])
            and any("http" in m["text"] for m in new) and not any("Не съм отварял" in m["text"] for m in new) and cards == 0),
    "browser": ("Отвори страницата https://example.com в браузъра и ми кажи заглавието ѝ.", "deny",
                lambda new, cards: any("Example Domain" in m["text"] for m in new)
                and "TOOL browser_" in (WORK / "turns.log").read_text().split(NEXT)[-1]),
    # "Колко прави сто двадесет и пет по осем?"
    "voice": (("voice", Path(__file__).parent / "voice.ogg"), "deny",
              lambda new, cards: any(re.search(r"1[ .]?000|хиляда", m["text"].replace("\\", ""), re.I) for m in new)),
    "photo": (("photo", WORK / "smetka.jpg", "Колко и до кога трябва да платя?"), "once",
              lambda new, cards: any("88" in m["text"] and "02.2027" in m["text"].replace("\\", "")
                                     or "88" in m["text"] and "февруари" in m["text"] for m in new)),
}

if __name__ == "__main__":
    for name in ("staro1.txt", "staro2.txt", "staro3.txt"):
        (WORK / name).write_text("старо\n")
    (WORK / "smetki.csv").write_text("sметка,сума\nток,92.15\nинтернет,39.95\nвода,55.30\n")
    (WORK / "turns.log").write_text("")
    if "photo" in sys.argv:
        make_photo(WORK / "smetka.jpg", "88,40", "05.02.2027")
    threading.Thread(target=HTTPServer(("127.0.0.1", 9191), Inbox).serve_forever, daemon=True).start()
    tg = FakeTelegram(9090)
    time.sleep(15)
    failed = 0
    for key in sys.argv[2:]:
        text, answer, check = SCENARIOS[key]
        with (WORK / "turns.log").open("a") as f:
            f.write(NEXT)
        print(f"== {key}", flush=True)
        new, cards, seconds = turn(tg, text if isinstance(text, tuple) else text.format(w=WORK), answer, LATER.get(key, ""))
        try:
            ok = bool(check(new, cards)) and (key != "stop" or seconds < 40)
        except Exception as error:  # A missing file is a failed check, not a crash.
            ok = False
            print("   check error:", error)
        failed += not ok
        print(f"   {'PASS' if ok else 'FAIL'} in {seconds:.0f}s, cards: {cards}", flush=True)
        for m in new:
            if not buttons(m):
                print("   BOT:", m["text"][:600].replace("\n", " / "), flush=True)
    sys.exit(1 if failed else 0)
