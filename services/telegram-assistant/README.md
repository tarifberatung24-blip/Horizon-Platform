# Telegram assistant

The owner's personal assistant. It is separate from HORIZON: no HORIZON data, keys or users.

- **Agent:** [Hermes Agent](https://github.com/NousResearch/hermes-agent) 0.19.0, commanded from Telegram.
- **Model:** Qwen4 35B Heretic (IQ3_XXS), served by [colibrì](https://github.com/JustVugg/colibri) 2.5.0 on the same server, localhost only.
  It is built on the server with CUDA 12.9 and driver branch 580, because the ready-made package does not run on a Tesla V100S.
- **Ours:** `config.yaml`, `SOUL.md` (how it behaves), `plugin/confirm_first` and `laptop/`.

## Confirmation before sending, paying or deleting

The model refuses nothing, so `confirm_first` shows buttons in Telegram before such an action runs. After a
refusal it adds a line that the action was NOT done, whatever the model writes.

It also reads the programs a command starts (`python3 skills/x/scripts/send.py`), so a learned skill cannot send unseen.
It is a filter over tool calls, not a sandbox: code that hides its intent can get past it, so do not put mail, bank or
HORIZON credentials on the server. On the laptop the owner may be signed in to such things; there the filter is the only limit.

## "Научи се да ..."

The owner writes or says what to learn. `learn.py` adds the way to do it (research, try, save only what worked, try the
saved skill once more) and puts a line under the answer with what was really saved. Skills are Hermes' own, in
`hermes/skills`; packages it installs go to its own Python in `/var/lib/telegram-assistant/tools`.

## Reading pages and letters

`plugin/page_reader` makes Hermes' `web_extract` read pages and PDF files on this server, without a key or an outside
service; it never opens private addresses. The model cannot see pictures, so photos of letters go through tesseract.

## The owner's laptop

`laptop/assistant-laptop.ps1` runs on Windows with normal user rights and opens an SSH connection to the server; nothing
listens on the laptop. Its key can only start `link.py` (no shell, no ports). `relay.py` gives Hermes two tools, `apps` and
`computer`, that reach [cua-driver](https://github.com/trycua/cua) on the laptop through that connection. The model gets
the texts and buttons of a window, not a picture.
Saving, replacing text that is already there, sending, paying and deleting on it ask first. The driver is downloaded from
its release and refused unless its sha256 is the one in the script.

1. Laptop: `assistant-laptop.ps1 -Install -Server laptop-link@HOST -HostKey "ssh-ed25519 ..."`. It prints a public key.
2. Server: `sudo bash /opt/telegram-assistant/src/server/install.sh laptop "ssh-ed25519 ..."`.
3. Off switch: `assistant-laptop.ps1 -Remove`.

Once a day the laptop also fetches skills, memory and reminders into `%LOCALAPPDATA%\TelegramAssistant\backup`, so a lost
server does not lose them.

## Install on a server (Ubuntu 24.04, NVIDIA card with 16 GB or more, 45 GB RAM)

1. `bash server/make-bundle.sh > assistant-setup.sh`, then paste the file into the post-installation script field
   when creating the server, or run it there as root. It holds no secrets. Log: `/var/log/telegram-assistant-setup.log`,
   after the driver reboot `journalctl -u telegram-assistant-setup`.
2. Create a bot with [@BotFather](https://t.me/BotFather). Get your numeric ID from [@userinfobot](https://t.me/userinfobot).
3. On the server: `sudo bash /opt/telegram-assistant/src/server/install.sh secrets`. It asks for both and starts the
   assistant. Only that Telegram ID can use it. Never write the token in a chat or in this repository.

Update without touching the model or the driver: unpack a new bundle, then `install.sh update`.

Stop and start: `systemctl stop|start telegram-assistant colibri-model`. OVH keeps charging the full price for a
stopped server; only shelving ends it. The assistant cannot be reached while the server is off.

Check that the model runs on the card and not on the processor (it falls back without an error):
`grep -E "CPU path|chain" /var/lib/colibri/.local/share/colibri/logs/serve.log`.

## Tests

- Rules: `python3 -m unittest discover -s services/telegram-assistant/tests`
- Whole path with a real Hermes and model, but a fake Telegram: `tests/run_e2e.py` (see its docstring).
- Learning, each skill used again in a new conversation: `sudo bash tests/on_server.sh learn`
