#!/usr/bin/env bash
# Checks an installed server with invented offices on a local phone line: voice speed, then whole calls. Nothing is dialled outside.
#   sudo bash test/on_server.sh scripted    (scripted answers instead of the model, needs no key)
#   sudo bash test/on_server.sh real        (the model from /etc/phone-agent.env)
#   sudo bash test/on_server.sh horizon     (the same model, with the jobs Horizon makes from its cases)
set -uo pipefail
mode="${1:?scripted, real or horizon}"
cd "$(dirname "$0")/.."
work="$(mktemp -d /var/lib/phone-agent-check.XXXXXX)"
set -a; . /etc/phone-agent.env; set +a
export AGENT_DATA_DIR="$work/calls" ASTERISK_SPOOL="$work/line/agent/spool/outgoing" AGENT_PORT=9092
export OFFICE_TTS_KIND=zonos OFFICE_TTS_URL="$TTS_URL" OFFICE_TTS_VOICE=default_c3e5171519823be5

echo "== Services"
for s in phone-hearing phone-voice phone-voice-bg; do echo "$s $(systemctl is-active $s)"; done
nvidia-smi --query-gpu=name,memory.used,memory.total --format=csv,noheader

for _ in $(seq 60); do curl -sf "$TTS_URL/v2/speakers" -o "$work/speakers.json" && break; sleep 2; done
for v in "$TTS_VOICE" "$OFFICE_TTS_VOICE"; do
  grep -q "$v" "$work/speakers.json" || { echo "phone-voice has no voice $v"; exit 1; }
done
journalctl -u phone-voice -b --no-pager -o cat | grep -a "backend =" | tail -1

echo "== Voice speed"
node --input-type=module - <<'JS'
import { createTts } from "./backends.mjs";
import { loadConfig } from "./config.mjs";
const tts = createTts(loadConfig({ ...process.env, LLM_URL: "http://unused" }).tts("de"));
const text = "Guten Tag, hier ist der digitale Assistent von Frau Testova. Der Termin ist am 14. Januar um 10 Uhr 30.";
for (let i = 0; i < 4; i++) {
  const t0 = performance.now();
  let first = 0, bytes = 0;
  for await (const piece of tts.stream(text)) { if (piece.length && !first) first = performance.now(); bytes += piece.length; }
  const took = (performance.now() - t0) / 1000;
  console.log(`first sound after ${Math.round(first - t0)} ms, ${(bytes / 16000).toFixed(1)} s of speech in ${took.toFixed(1)} s`);
}
JS
[ $? = 0 ] || { echo "The voice does not work, no calls made."; exit 1; }

fake=
stop() {
  [ -n "$fake" ] && kill "$fake"
  for n in agent office; do asterisk -C "$work/line/$n/etc/asterisk.conf" -rx "core stop now" >/dev/null 2>&1; done
}
trap stop EXIT
if [ "$mode" = scripted ]; then
  PORT=8110 node test/fake-llm.mjs & fake=$!
  export LLM_URL=http://127.0.0.1:8110/v1 LLM_KEY=
  systemctl is-active -q phone-agent && echo "phone-agent is running and holds the port, stop it first" && exit 1
else
  systemctl stop phone-agent
fi
bash test/line.sh "$work/line" || exit 1
echo "== Calls ($mode)"
if [ "$mode" = horizon ]; then node test/horizon-calls.mjs "$work/calls"; else node test/run.mjs "$work/calls" jobcenter inkasso arbeitsagentur; fi
echo "exit $?, sound and logs in $work/calls"
nvidia-smi --query-gpu=memory.used --format=csv,noheader
[ "$mode" != scripted ] && systemctl start phone-agent
exit 0
