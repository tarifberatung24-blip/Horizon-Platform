#!/bin/bash
# Checks an installed server: is the model on the card, how fast is it, and do real tasks work.
# Uses the installed Hermes and model with a fake Telegram, in a folder of its own. Needs no bot token. Run as root:
#   sudo bash on_server.sh [scenario...]      (default: all scenarios in run_e2e.py)
set -uo pipefail
cd "$(dirname "$0")"
APP=/opt/telegram-assistant
RUN=/var/lib/telegram-assistant/check
# "learn [lesson...]" runs run_learn.py instead.
script=run_e2e.py
[ "${1:-}" = learn ] && { script=run_learn.py; shift; set -- "${@:-}"; }
[ $# -gt 0 ] || set -- file delete_yes delete_no send_no sum cron remind job_delete send_yes web browser voice photo join stop

echo "== Card"
nvidia-smi --query-gpu=name,driver_version,memory.used,memory.total --format=csv,noheader
free -g | sed -n 2p
grep -aE "CPU path|no visible|\[chain\]|\[qtier\]|== Qwen" /var/lib/colibri/.local/share/colibri/logs/serve.log | tail -12 | cut -c1-240

echo "== Speed"
python3 - <<'PY'
import json, time, urllib.request
def ask(prompt, n):
    body = {"model": "heretic", "max_tokens": n, "stream": True, "stream_options": {"include_usage": True},
            "messages": [{"role": "user", "content": prompt}]}
    req = urllib.request.Request("http://127.0.0.1:8080/v1/chat/completions", json.dumps(body).encode(),
                                 {"content-type": "application/json"})
    start, first, usage = time.time(), None, {}
    for line in urllib.request.urlopen(req, timeout=900):
        if line.startswith(b"data: {"):
            data = json.loads(line[6:])
            usage = data.get("usage") or usage
            delta = (data.get("choices") or [{}])[0].get("delta", {})
            if first is None and (delta.get("content") or delta.get("reasoning_content")):
                first = time.time()
    end, out = time.time(), usage.get("completion_tokens", 0)
    print(f"  prompt {usage.get('prompt_tokens')} tokens: first word {first - start:.1f}s, then {(out - 1) / max(end - first, .01):.0f} tokens/s")
ask("Здравей! Кой си ти?", 200)
for run in range(3):
    ask(f"Опит {run}. " + "".join(f"Ред {i}: сметка номер {i * 7 + run} е платена. " for i in range(700)) + "Обобщи с две изречения.", 300)
PY

echo "== Tasks (fake Telegram)"
rm -rf "$RUN"
install -d -o assistant -g assistant "$RUN" "$RUN/tests"
cp -r voice.ogg run_e2e.py run_learn.py fake_telegram.py turn_log "$RUN/tests/"
mkdir -p "$RUN/home/plugins" "$RUN/work" "$RUN/owner"
cp -r ../plugin/* turn_log "$RUN/home/plugins/"
cp ../SOUL.md "$RUN/home/"
sed 's/    - confirm_first/    - confirm_first\n    - turn_log/; s/  mode: manual/  mode: manual\n  destructive_slash_confirm: false/' ../config.yaml > "$RUN/home/config.yaml"
cat >> "$RUN/home/config.yaml" <<'YAML'
platforms:
  telegram:
    enabled: true
    extra:
      base_url: http://127.0.0.1:9090/bot
YAML
printf 'TELEGRAM_BOT_TOKEN=777:TESTTOKEN\nTELEGRAM_ALLOWED_USERS=4242\nTELEGRAM_HOME_CHANNEL=4242\n' > "$RUN/home/.env"
chown -R assistant:assistant "$RUN"
# A home folder of its own: what a test makes must not turn up for the real assistant. Only the speech model is shared.
runuser -u assistant -- env HOME="$RUN/owner" HF_HOME=/var/lib/telegram-assistant/.cache/huggingface HERMES_HOME="$RUN/home" TURN_LOG="$RUN/work/turns.log" \
  AGENT_BROWSER_EXECUTABLE_PATH=/usr/bin/google-chrome-stable \
  VIRTUAL_ENV=/var/lib/telegram-assistant/tools SCRIPT="$script" PATH="/var/lib/telegram-assistant/tools/bin:$APP/node/bin:$APP/venv/bin:/usr/local/bin:/usr/bin:/bin" bash -c '
  cd "$HERMES_HOME/../work"
  timeout 5400 python3 ../tests/$SCRIPT "$PWD" $@ & test=$!
  sleep 1
  hermes gateway run > ../gateway.log 2>&1 & gateway=$!
  wait $test; echo "exit $?"; kill $gateway' _ "$@"
nvidia-smi --query-gpu=memory.used --format=csv,noheader
