"""python3 -m unittest discover -s services/telegram-assistant/tests"""

import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "plugin" / "confirm_first"))

from rules import DELETE, PAY, SEND, SETTINGS, describe, not_done_note, reason_to_ask, refs_from_snapshot  # noqa: E402

PAGE = """- heading "Warenkorb" [ref=e1]
- link "Impressum" [ref=e2]
- button "Zahlungspflichtig bestellen" [ref=e3]
- button "Weiter" [ref=e4]
- link "Konto löschen" [ref=e5]"""


class Rules(unittest.TestCase):
    def check(self, expected, tool, **args):
        self.assertEqual(reason_to_ask(tool, args, refs_from_snapshot(PAGE)), expected, (tool, args))

    def test_reading_runs_without_asking(self):
        for cmd in ("ls -la", "cat a.txt", "curl -s https://example.org", "python3 plan.py", "grep -r form .",
                    "mkdir x && echo hi > x/a.txt", "git status", "df -h", "wget https://example.org/a.pdf"):
            self.check(None, "terminal", command=cmd)
        self.check(None, "execute_code", code="print(sum(range(10)))")
        self.check(None, "write_file", path="/root/notes.md", content="rm everything")
        self.check(None, "browser_click", ref="@e2")

    def test_deleting_asks(self):
        for cmd in ("rm a.txt", "cd /tmp && rm -rf x", "find . -name '*.log' -delete", "/bin/rm a", "sudo rm a",
                    "bash -c 'rm a'", "git clean -fd", "psql -c 'DROP TABLE a'"):
            self.check(DELETE, "terminal", command=cmd)
        self.check(DELETE, "execute_code", code="import os\nos.remove('a')")
        self.check(DELETE, "execute_code", code="Path('a').unlink()")
        self.check(DELETE, "patch", patch="*** Delete File: a.txt")
        self.check(DELETE, "cronjob", action="remove", job_id="1")

    def test_sending_asks(self):
        for cmd in ("curl -X POST https://a.b", "curl -d x=1 https://a.b", "curl https://a.b --json '{}'",
                    "curl -F file=@a https://a.b", "echo hi | mail -s x a@b.c", "scp a host:", "git push"):
            self.check(SEND, "terminal", command=cmd)
        self.check(SEND, "execute_code", code="requests.post('https://a.b')")
        self.check(SEND, "execute_code", code="import smtplib")
        self.check(SEND, "send_message", target="telegram:1", message="x")

    def test_buttons(self):
        self.check(PAY, "browser_click", ref="@e3")
        self.check(PAY, "browser_click", ref="@e4")
        self.check(PAY, "browser_click", ref="@e5")
        self.check(PAY, "browser_click", ref="@e99")
        self.check(PAY, "browser_press", key="Enter")
        self.check(None, "browser_press", key="Tab")

    def test_own_settings_ask(self):
        self.check(SETTINGS, "terminal", command="sed -i s/manual/off/ ~/.hermes/config.yaml")
        self.check(SETTINGS, "write_file", path="/home/assistant/.hermes/plugins/x.py", content="")

    def test_question_names_the_exact_action(self):
        self.assertIn("rm a.txt", describe("terminal", {"command": "rm a.txt"}, DELETE, {}))
        self.assertIn("Zahlungspflichtig", describe("browser_click", {"ref": "@e3"}, PAY, refs_from_snapshot(PAGE)))

    def test_real_snapshot_attributes_are_read(self):
        refs = refs_from_snapshot('- heading "A" [level=1, ref=e1]\n- checkbox "AGB" [checked=false, ref=e2]\n- link "B" [ref=e3]')
        self.assertEqual(sorted(refs), ["e1", "e2", "e3"])

    def test_refusal_is_stated_once_with_the_command(self):
        note = not_done_note([("deny", "rm  a.txt"), ("deny", "rm a.txt"), ("timeout", "x" * 300)])
        self.assertEqual(note.count("rm a.txt"), 1)
        self.assertIn("ти отказа", note)
        self.assertIn("няма отговор навреме", note)
        self.assertLess(len(note), 340)
        self.assertIn("`rm a.txt`", note)


if __name__ == "__main__":
    unittest.main()
