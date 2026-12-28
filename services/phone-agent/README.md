# Phone agent (standalone)

Gets a task in any platform language, phones an office, clears it up in the chosen call language and writes a report
in the user's language. Not connected to Horizon yet, and it has no phone line yet.

## How a call works

1. `agent.mjs` turns the task into a goal, questions, conditions and facts.
2. Asterisk dials. The sound of the call goes to the agent over AudioSocket (8 kHz).
3. `conversation.mjs` runs the talk: speech recognition, language model, voice.
4. After the call: `report.json` (outcome, what was cleared up, what is open, appointment, transcript) and, only after a
   clear "yes" at the start, `recording.wav`. Without a "yes" no sound is kept; a later "no" deletes it.

## Turn taking (`turns.mjs`)

| Situation | What the agent does |
|---|---|
| It is interrupted | stops after 0.2 s of speech, remembers how far it was heard, answers what was said |
| "Mhm", "ja" while it talks | goes on with its sentence |
| Half a sentence, digits | waits longer before it answers |
| The other side goes on after a pause | withdraws its answer and listens to the whole thought |
| "Einen Moment bitte" | waits silently for up to 2 minutes |
| Nobody speaks | asks "sind Sie noch da?" after 9 s, says goodbye after the third silence |

## Safety

- Only numbers in `ALLOWED_NUMBERS` can be dialled; empty means none.
- It says at the start that it is a digital assistant and for whom it calls.
- The prompt forbids passwords, codes, IBAN, payment promises and admitting a debt.

## Settings (environment)

`STT_URL`, `STT_KEY`, `STT_MODEL`, `STT_EXTRA` · `LLM_URL`, `LLM_KEY`, `LLM_MODEL`, `LLM_EXTRA` ·
`TTS_URL`, `TTS_KIND` (`piper` or `ovh`), `TTS_KEY`, `TTS_VOICE`, `TTS_CODE`, each also per language, e.g. `TTS_URL_RU` ·
`ALLOWED_NUMBERS`, `DIAL_TEMPLATE`, `ASTERISK_SPOOL`, `AGENT_DATA_DIR`, `MAX_CALL_MINUTES`.

Speech recognition and the language model are OpenAI-compatible URLs, so they can be OVH AI Endpoints or our own server:

```bash
pip install -r requirements.txt
python stt_server.py 8100                                             # hearing, 25 European languages
python -m piper.http_server --host 127.0.0.1 -m de_DE-thorsten-medium.onnx --port 8101   # voice
node agent.mjs job.json
```

## Tests

```bash
pnpm exec vitest run services/phone-agent   # rules, from the repository root, no phone needed
test/line.sh /tmp/line                   # two local Asterisk exchanges joined by a real SIP line
node test/fake-llm.mjs &                 # optional: scripted answers instead of a model
node test/run.mjs /tmp/calls             # three calls with invented offices
```

`test/office.mjs` plays the office: it interrupts, pauses inside sentences and asks to wait. Nothing leaves the machine.
