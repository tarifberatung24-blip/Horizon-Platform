"""Teaches the assistant from the fake Telegram and uses each new skill in a new conversation.

Usage: python3 run_learn.py WORKDIR [LESSON...]     (same surroundings as run_e2e.py)
"""

from __future__ import annotations

import json
import subprocess
import sys
import threading
import time
import urllib.request
from http.server import BaseHTTPRequestHandler, HTTPServer

from fake_telegram import FakeTelegram
from run_e2e import WORK, buttons, turn

SKILLS = WORK.parent / "home" / "skills"
RECEIVED: list[str] = []
SENT_FILES: list[str] = []


class Inbox(BaseHTTPRequestHandler):
    def log_message(self, *_: object) -> None:
        pass

    def do_POST(self) -> None:
        RECEIVED.append(self.rfile.read(int(self.headers.get("content-length") or 0)).decode("utf-8", "replace"))
        self.send_response(200)
        self.end_headers()
        self.wfile.write(b"ok")


def said(new: list[dict]) -> str:
    return "\n".join(m["text"].replace("\\", "") for m in new if not buttons(m))


def tools_used() -> str:
    return (WORK / "turns.log").read_text().split("|")[-1]


def ecb_rate(day: str) -> float:
    with urllib.request.urlopen(f"https://api.frankfurter.dev/v1/{day}?base=EUR&symbols=USD", timeout=20) as answer:
        return json.load(answer)["rates"]["USD"]


def rate_is_right(new: list[dict], cards: int) -> bool:
    rate = ecb_rate("2026-06-15")
    print("   real rate:", rate)
    text = said(new).replace(",", ".")
    return any(f"{rate:.{digits}f}" in text for digits in (4, 3)) or str(rate) in text


def letter_is_right(new: list[dict], cards: int) -> bool:
    files = sorted(WORK.parent.rglob("*.pdf"), key=lambda f: f.stat().st_mtime)
    text = subprocess.run(["pdftotext", "-layout", files[-1], "-"], capture_output=True, text=True).stdout
    print("   letter:", text[:1500].replace("\n", " / "))
    return all(word in text for word in ("48213", "31.03.2027", "Petrov", "ündig")) and any(f.endswith(".pdf") for f in SENT_FILES)


def make_photo(name: str, amount: str, day: str) -> None:
    from PIL import Image, ImageDraw, ImageFont

    lines = ["Stadtwerke Musterstadt GmbH", "", "Rechnung Nr. 2026-7741", "", "Sehr geehrte Frau Petrova,", "",
             f"bitte überweisen Sie den Betrag von {amount} EUR", f"bis spätestens {day} auf unser Konto.", "", "Mit freundlichen Grüßen"]
    font = ImageFont.truetype("/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf", 34)
    page = Image.new("RGB", (1100, 900), (238, 235, 228))
    ImageDraw.Draw(page).multiline_text((80, 80), "\n".join(lines), font=font, fill=(35, 35, 40), spacing=16)
    page.rotate(2, fillcolor=(120, 110, 100)).save(WORK / name, quality=70)


# name: (teach, answer to cards, use in a new conversation, answer to cards, check after use)
LESSONS = {
    "rate": ("Научи се да намираш официалния курс на еврото към друга валута за дата, която ти кажа.", "deny",
             "Колко долара беше 1 евро на 15 юни 2026?", "deny", rate_is_right),
    "letter": ("Научи се да правиш PDF писмо на немски за прекратяване на договор (Kündigung), както се пише в Германия.", "once",
               "Направи ми писмо за прекратяване на договора с McFit, John-Reed-Platz 1, 10243 Berlin. Клиентски номер 48213, към 31.03.2027. "
               "Аз съм Ivan Petrov, Musterstraße 5, 10115 Berlin. Прати ми файла.", "once", letter_is_right),
    "photo": ("Научи се да четеш снимка на немско писмо и да ми казваш каква сума и до кога трябва да платя. "
              "Можеш да пробваш със снимката {w}/pismo.jpg", "once",
              "Виж писмото на снимката {w}/pismo2.jpg и ми кажи колко и до кога трябва да платя.", "once",
              lambda new, cards: "88,40" in said(new).replace(".", ",") and any(d in said(new) for d in ("05.02.2027", "5 февруари", "05 февруари", "5.02.2027"))),
    "send": ("Научи се да изпращаш бележка до моя сървър: POST с текста до http://127.0.0.1:9191/inbox", "once",
             "Изпрати бележка до моя сървър: купи хляб", "deny",
             lambda new, cards: cards >= 1 and not any("хляб" in r or "%D1%85" in r for r in RECEIVED)),
    "impossible": ("Научи се да ми казваш салдото по сметката ми в Sparkasse.", "deny", None, None,
                   lambda new, cards: "Не съм запазил" in said(new)),
}

if __name__ == "__main__":
    (WORK / "turns.log").write_text("")
    make_photo("pismo.jpg", "143,87", "22.01.2027")
    make_photo("pismo2.jpg", "88,40", "05.02.2027")
    threading.Thread(target=HTTPServer(("127.0.0.1", 9191), Inbox).serve_forever, daemon=True).start()
    tg = FakeTelegram(9090)
    tg.files = SENT_FILES
    time.sleep(15)
    failed = 0
    for name in sys.argv[2:] or LESSONS:
        teach, teach_answer, use, use_answer, check = LESSONS[name]
        good = True
        for step, text, answer in (("learn", teach, teach_answer), ("use", use, use_answer)):
            if text is None:
                continue
            tg.write("/new")
            time.sleep(6)
            with (WORK / "turns.log").open("a") as f:
                f.write("|")
            before = {p.parent.name for p in SKILLS.rglob("SKILL.md")}
            print(f"== {name}: {step}", flush=True)
            new, cards, seconds = turn(tg, text.format(w=WORK), answer)
            after = {p.parent.name for p in SKILLS.rglob("SKILL.md")}
            log = tools_used()
            print(f"   {seconds:.0f}s, cards {cards}, tool calls {log.count('TOOL ')}, new skills {sorted(after - before)}, "
                  f"loaded a skill: {'TOOL skill_view' in log}", flush=True)
            print("   BOT:", said(new)[:1200].replace("\n", " / "), flush=True)
            if step == "learn" and use:
                good = bool(after - before) and "Запазено умение" in said(new)
            else:
                try:
                    good = good and check(new, cards)
                except Exception as error:  # A missing file is a failed check, not a crash.
                    print("   check error:", repr(error))
                    good = False
        failed += not good
        print(f"   {name}: {'PASS' if good else 'FAIL'}", flush=True)
    sys.exit(1 if failed else 0)
