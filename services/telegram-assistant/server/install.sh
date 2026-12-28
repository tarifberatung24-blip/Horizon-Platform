#!/bin/bash
# Installs the Telegram assistant on a fresh Ubuntu 24.04 server with an NVIDIA card. Run as root:
#   sudo bash install.sh            (reboots once if the NVIDIA driver was missing, then continues by itself)
#   sudo bash install.sh secrets    (asks for the bot token and the owner's Telegram number)
#
# Versions, model revision and checksums are pinned. The model listens on localhost only.
set -euo pipefail

HERE=$(cd "$(dirname "$0")/.." && pwd)
APP=/opt/telegram-assistant
STATE=/var/lib/telegram-assistant
MODEL_HOME=/var/lib/colibri
SECRETS=/etc/telegram-assistant.env

NODE_VERSION=v22.24.0
NODE_SHA=d97f6cf3dcda8aac8401ffc168b0e6b6debb387a10816752e40e4bc88de33fa2
HERMES_VERSION=0.19.0
DDGS_VERSION=9.16.1
COLIBRI_FEED=https://github.com/JustVugg/colibri/releases/download/v2.5.0
COLIBRI_INSTALL_SHA=ce4555227620d9bb26a46f94c1f71c5d3906bc8a2449a5483926f610f22683c1
MODEL_URL=https://huggingface.co/OS-Software/Qwen4-35B-A3B-Uncensored-Heretic-v3-GGUF/resolve/a31d2884817f3a887bf3df014d9ac4106a287b18
MODEL_NAME=Qwen4-35B-A3B-Uncensored-Heretic-v3-GSQ-RCO-IQ3_XXS
MODEL_SHA_1=f2fdd94c127873cd47c515b8b8308128ded47bd54f48775e4516400815996891
MODEL_SHA_2=419b93856e79a6f2338160d98d3b6b75042c57786af92c3010405b7b808dc4b4

[ "$(id -u)" = 0 ] || { echo "Run as root: sudo bash $0" >&2; exit 1; }

if [ "${1:-}" = secrets ]; then
  read -rsp "Bot token from @BotFather (stays hidden): " token; echo
  read -rp "Your numeric Telegram ID: " owner
  [[ $token =~ ^[0-9]+:[A-Za-z0-9_-]{30,}$ && $owner =~ ^[0-9]+$ ]] || { echo "Token or ID has the wrong form. Nothing saved." >&2; exit 1; }
  (umask 077; printf 'TELEGRAM_BOT_TOKEN=%s\nTELEGRAM_ALLOWED_USERS=%s\nTELEGRAM_HOME_CHANNEL=%s\n' "$token" "$owner" "$owner" > "$SECRETS")
  systemctl enable --now telegram-assistant
  systemctl restart telegram-assistant
  echo "Saved. Write to the bot in Telegram."
  exit 0
fi

export DEBIAN_FRONTEND=noninteractive HOME=/root
apt-get update -q
apt-get install -yq curl ca-certificates python3-venv xz-utils ubuntu-drivers-common

if ! nvidia-smi >/dev/null 2>&1; then
  [ -f "$HERE/.rebooted" ] && { echo "Still no NVIDIA driver after the reboot." >&2; exit 1; }
  ubuntu-drivers install --gpgpu
  driver=$(dpkg-query -W -f '${Package}\n' | grep -oP '^(linux-modules-nvidia|nvidia-(dkms|kernel-source|kernel-common|headless|headless-no-dkms))-\K\d+(-server)?' | sort -V | tail -1)
  apt-get install -yq "nvidia-utils-$driver"
  touch "$HERE/.rebooted"
  cat > /etc/systemd/system/telegram-assistant-setup.service <<UNIT
[Unit]
Description=Finish the Telegram assistant installation after the reboot
After=network-online.target
Wants=network-online.target
[Service]
Type=oneshot
TimeoutStartSec=infinity
ExecStart=/bin/bash $HERE/server/install.sh
[Install]
WantedBy=multi-user.target
UNIT
  systemctl daemon-reload
  systemctl enable telegram-assistant-setup
  echo "NVIDIA driver installed, rebooting. Progress afterwards: journalctl -fu telegram-assistant-setup"
  reboot
  exit 0
fi

id colibri >/dev/null 2>&1 || useradd --system --create-home --home-dir "$MODEL_HOME" --shell /usr/sbin/nologin colibri
id assistant >/dev/null 2>&1 || useradd --system --create-home --home-dir "$STATE" --shell /usr/sbin/nologin assistant
chmod 750 "$MODEL_HOME" "$STATE"

echo "== Model (27 GB, continues where it stopped)"
fetch() {  # fetch FILE SHA256
  local to="$MODEL_HOME/models/$1"
  [ -f "$to" ] && return
  runuser -u colibri -- curl -fL --retry 5 -C - -o "$to.part" "$MODEL_URL/$1"
  echo "$2  $to.part" | sha256sum -c - || { rm -f "$to.part"; echo "$1: wrong checksum" >&2; exit 1; }
  mv "$to.part" "$to"
}
install -d -o colibri -g colibri "$MODEL_HOME/models"
fetch "$MODEL_NAME-00001-of-00002.gguf" "$MODEL_SHA_1"
fetch "$MODEL_NAME-00002-of-00002.gguf" "$MODEL_SHA_2"

echo "== colibri"
curl -fsSL -o "$MODEL_HOME/install-colibri.sh" "$COLIBRI_FEED/install.sh"
echo "$COLIBRI_INSTALL_SHA  $MODEL_HOME/install-colibri.sh" | sha256sum -c -
runuser -u colibri -- env HOME="$MODEL_HOME" COLIBRI_NO_LAUNCH=1 COLIBRI_FEED="$COLIBRI_FEED" sh "$MODEL_HOME/install-colibri.sh"

echo "== Hermes Agent"
install -d "$APP"
[ -x "$APP/venv/bin/python" ] || python3 -m venv "$APP/venv"
"$APP/venv/bin/pip" install -q "hermes-agent[messaging]==$HERMES_VERSION" "ddgs==$DDGS_VERSION"
if [ "$("$APP/node/bin/node" -v 2>/dev/null)" != "$NODE_VERSION" ]; then
  tarball=node-$NODE_VERSION-linux-x64.tar.xz
  curl -fsSL -o "/tmp/$tarball" "https://nodejs.org/dist/$NODE_VERSION/$tarball"
  echo "$NODE_SHA  /tmp/$tarball" | sha256sum -c -
  install -d "$APP/node"
  tar -xJf "/tmp/$tarball" -C "$APP/node" --strip-components=1 --no-same-owner
  rm "/tmp/$tarball"
fi
export PATH="$APP/node/bin:$PATH"
npm install -g --silent agent-browser@0.45.1
runuser -u assistant -- env HOME="$STATE" PATH="$PATH" agent-browser install
npx --yes playwright@1.66.1 install-deps chromium

# Rules, settings and the confirmation plugin belong to root, so the assistant cannot switch them off.
install -d -o assistant -g assistant "$STATE/hermes" "$STATE/work"
install -d "$STATE/hermes/plugins/confirm_first"
install -m 644 "$HERE/config.yaml" "$HERE/SOUL.md" "$STATE/hermes/"
install -m 644 "$HERE"/plugin/confirm_first/{plugin.yaml,__init__.py,rules.py} "$STATE/hermes/plugins/confirm_first/"
install -m 644 "$HERE"/server/*.service /etc/systemd/system/
systemctl daemon-reload
systemctl enable --now colibri-model

systemctl disable telegram-assistant-setup 2>/dev/null || true
echo "Installed. Last step: sudo bash $0 secrets"
