# Phone agent

Gets a task in any platform language, phones an office, clears it up in the chosen call language and writes a report
in the user's language. It runs on its own (`agent.mjs`) or for Horizon (`server.mjs`). A phone line is connected with `line-setup.sh`.

## How a call works

1. `agent.mjs` turns the task into a goal, questions, conditions and facts.
2. Asterisk dials. The sound of the call goes to the agent over AudioSocket (8 kHz).
3. `conversation.mjs` runs the talk: speech recognition, language model, voice.
4. After the call: `report.json` (outcome, what was cleared up, what is open, appointment, transcript) and, only after a
   clear "yes" at the start, `recording.wav`. Without a "yes" no sound is kept; a later "no" deletes it.
5. A recorded call is also translated line by line and spoken in the user's language (`retell.mjs`, `retold.wav`).

## For Horizon (`server.mjs`)

| Request | Answer |
|---|---|
| `POST /calls` with an `id` and the job | 202; the same `id` again never rings twice |
| `GET /calls/<id>` | `waiting`, `calling`, `failed`, or `done` with the report (never the transcript) |
| `POST /calls` with `follows` (an earlier call) and `confirm` `{date, time, place}` | the second call: the same number, and only this time may be agreed to |
| `GET /calls/<id>/live?from=<frame>` | the talk while it goes on, 16-bit sound at 8000 Hz; 202 before the office agreed, 403 after a "no" |
| `GET /calls/<id>/recording`, `/retold` | the recording, and the talk in the user's language, if the office agreed |
| `POST /calls/<id>/cancel` | the agent says goodbye and hangs up, at most 15 s later, whatever the office says |
| `DELETE /calls/<id>/sound` | Horizon has stored the sound in the user's account: it is deleted here |

`PHONE_AGENT_TOKEN` (24 characters or more) protects it; `PHONE_AGENT_HOST` and `PHONE_AGENT_PORT` (8090) place it.
Horizon finds it through `PHONE_AGENT_URL` and `PHONE_AGENT_TOKEN`; in production `HORIZON_PHONE_CALLS_ENABLED` must be on too. One look at a call gives up after `PHONE_AGENT_READ_TIMEOUT_MS` (default 5000). The line takes `PHONE_AGENT_MAX_QUEUE` calls at once (waiting + calling together, default 5); past that a new job is refused with `429 {"error":"line_busy"}`.
The Horizon side is `lib/horizon/phone`: any of the user's cases, one "yes", then the report goes into the case and an
appointment becomes a reminder. Times the office only offered come back as `offers`: the user picks one in Horizon and a
second call confirms it. The agent never agrees to a time by itself. Recordings move into the private Supabase bucket `call-recordings`.

## Turn taking (`turns.mjs`)

| Situation | What the agent does |
|---|---|
| It is interrupted | stops after 0.2 s of speech, remembers how far it was heard, answers what was said |
| "Mhm", "ja" while it talks | goes on with its sentence |
| Half a sentence, digits | waits longer before it answers |
| The other side goes on after a pause | withdraws its answer and listens to the whole thought |
| "Einen Moment bitte" | waits silently for up to 2 minutes |
| The other side says goodbye | answers and hangs up, unless it still has a question |
| The model stops in the middle of a sentence | asks it for the whole sentence instead of saying half |
| Nobody speaks | asks "sind Sie noch da?" after 9 s, says goodbye after the third silence |

## Safety

- Only numbers in `ALLOWED_NUMBERS` can be dialled; empty means none.
- It says at the start for whom it calls and that it is an artificial intelligence, and asks before it records.
- The prompt forbids passwords, codes, IBAN, payment promises and admitting a debt.

## Settings (environment)

`STT_URL`, `STT_KEY`, `STT_MODEL`, `STT_EXTRA` · `LLM_URL`, `LLM_KEY`, `LLM_MODEL`, `LLM_EXTRA`, `LLM_THINKING` (`low`, `medium` or `high`, for the checks after the call) ·
`TTS_URL`, `TTS_KIND` (`piper`, `ovh` or `zonos`), `TTS_KEY`, `TTS_VOICE`, `TTS_CODE`, `TTS_BUFFER_MS`, each also per language, e.g.
`TTS_URL_RU` · `TTS_OTHER_URL_<LANG>`: the second voice when a call is retold; without `TTS_URL_<LANG>` that language is not retold ·
`ALLOWED_NUMBERS`, `DIAL_TEMPLATE`, `ASTERISK_SPOOL`, `AGENT_DATA_DIR`, `MAX_CALL_MINUTES`.

`zonos` is ZONOS3-Mini behind its own C++ server and sounds most natural. It needs a graphics card for live calls: on a
4-core CPU answers took about 3 s instead of about 1 s with `piper`. `TTS_BUFFER_MS` is the sound it collects before it starts
to speak; a slow machine needs about 1000.

Speech recognition and the language model are OpenAI-compatible URLs, so they can be OVH AI Endpoints or our own server:

```bash
pip install -r requirements.txt
python stt_server.py 8100                                             # hearing, 25 European languages
python -m piper.http_server --host 127.0.0.1 -m de_DE-thorsten-medium.onnx --port 8101   # voice
node agent.mjs job.json
```

## On a server

`bash install.sh` as root on Ubuntu 24.04 with an NVIDIA card and its driver installs everything above, `zonos` included, as
services that listen on 127.0.0.1 only. `bash install.sh secrets` then asks for the OVH AI Endpoints key, checks it and starts
`phone-agent`. `test/on_server.sh scripted` (or `real`, or `horizon` with jobs made from invented Horizon cases) measures the voice and places three calls to invented offices there.
`sudo bash line-setup.sh` connects an easybell SIP trunk: it asks for the SIP data (kept on the server only) and your test number,
runs Asterisk as the `phone-line` service and lets the agent call only that number.
`sudo bash line-setup.sh phone` instead uses a spare Android phone with
[Voice SIP Agent](https://github.com/sparkcyf/android-voice-sip-agent) as the line: the phone signs in to Asterisk over Tailscale
(nothing else listens), with a password you choose. Switch off incoming takeover in the app, so the phone's own calls stay on the phone.
`test/replay.mjs` writes the report and the retelling again for three finished talks, without a call.

German text goes through `german.mjs` before `zonos` speaks it: numbers, dates and amounts are written out as words.

## Tests

```bash
pnpm exec vitest run services/phone-agent   # rules, from the repository root, no phone needed
test/line.sh /tmp/line                   # two local Asterisk exchanges joined by a real SIP line
node test/fake-llm.mjs &                 # optional: scripted answers instead of a model
node test/run.mjs /tmp/calls             # three calls with invented offices
```

`test/office.mjs` plays the office: it interrupts, pauses inside sentences and asks to wait. Nothing leaves the machine.
