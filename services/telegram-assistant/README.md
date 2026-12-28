# Telegram assistant

The owner's personal assistant. It is separate from HORIZON: no HORIZON data, keys or users.

- **Agent:** [Hermes Agent](https://github.com/NousResearch/hermes-agent) 0.19.0, commanded from Telegram.
- **Model:** Qwen4 35B Heretic (IQ3_XXS), served by [colibrì](https://github.com/JustVugg/colibri) 2.5.0 on the same server, localhost only.
- **Ours:** `config.yaml`, `SOUL.md` (how it behaves) and `plugin/confirm_first`.

## Confirmation before sending, paying or deleting

The model refuses nothing, so `confirm_first` shows buttons in Telegram before such an action runs. After a
refusal it adds a line that the action was NOT done, whatever the model writes.

It is a filter over tool calls, not a sandbox: code that hides its intent can get past it. The real limit is
what the server can reach, so do not put mail, bank or HORIZON credentials on it.

## Install on a server (Ubuntu 24.04, NVIDIA card with 16 GB, 28 GB RAM)

1. `bash server/make-bundle.sh > assistant-setup.sh`, then paste the file into the post-installation script field
   when creating the server, or run it there as root. It holds no secrets. Log: `/var/log/telegram-assistant-setup.log`,
   after the driver reboot `journalctl -u telegram-assistant-setup`.
2. Create a bot with [@BotFather](https://t.me/BotFather). Get your numeric ID from [@userinfobot](https://t.me/userinfobot).
3. On the server: `sudo bash /opt/telegram-assistant/src/server/install.sh secrets`. It asks for both and starts the
   assistant. Only that Telegram ID can use it. Never write the token in a chat or in this repository.

Stop and start: `systemctl stop|start telegram-assistant colibri-model`. OVH keeps charging the full price for a
stopped server; only shelving ends it. The assistant cannot be reached while the server is off.

## Tests

- Rules: `python3 -m unittest discover -s services/telegram-assistant/tests`
- Whole path with a real Hermes and model, but a fake Telegram: `tests/run_e2e.py` (see its docstring).
