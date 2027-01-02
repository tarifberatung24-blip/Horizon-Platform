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
COLIBRI_TAG=v2.5.0
COLIBRI_COMMIT=250de8cee0a18a2fb5c4fb6ce5cf5a0d8532b5ca
# The last NVIDIA driver branch for Volta cards (Tesla V100/V100S); it also runs newer ones.
DRIVER=580-server
# colibri's ready-made CUDA package needs a card from 2020 or newer. CUDA 12.9 still builds for the V100S.
CUDA_REPO=https://developer.download.nvidia.com/compute/cuda/repos/ubuntu2404/x86_64
CUDA_KEY_SHA=7eb71103e32e813ea3e1c06bdb01b143f36feb8d83ecac2b0c11c9273f9e6822
export CUDA_HOME=/usr/local/cuda-12.9 CUDA_STATIC=1
CHROME_KEY_SHA=54dea5f6c2a26091578cf52a999cebc6b64df478d37ad4dce96376b711e3b27c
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

# The laptop's key may start one program and nothing else: no shell, no ports, no files.
if [ "${1:-}" = laptop ]; then
  key=${2:-}
  [[ $key =~ ^ssh-ed25519\ [A-Za-z0-9+/=]+(\ [A-Za-z0-9._@-]+)?$ ]] || { echo 'Usage: install.sh laptop "ssh-ed25519 AAAA... name"' >&2; exit 1; }
  printf 'restrict,command="/usr/bin/python3 %s/laptop/link.py" %s\n' "$APP" "$key" > /etc/ssh/laptop-link.keys
  echo "Saved. The laptop can connect as laptop-link@this-server. Host key for the laptop:"
  cut -d' ' -f1,2 /etc/ssh/ssh_host_ed25519_key.pub
  exit 0
fi

cd /
export DEBIAN_FRONTEND=noninteractive HOME=/root
apt-get update -q
apt-get install -yq curl ca-certificates python3-venv xz-utils git build-essential \
  ffmpeg jq poppler-utils pandoc imagemagick tesseract-ocr tesseract-ocr-bul tesseract-ocr-deu fonts-dejavu fonts-liberation
apt-get install -yq --no-install-recommends libreoffice-writer libreoffice-calc libreoffice-impress

# "update" renews everything except the driver and the model, which keep running.
if [ "${1:-}" != update ]; then
if ! nvidia-smi >/dev/null 2>&1; then
  [ -f "$HERE/.rebooted" ] && { echo "Still no NVIDIA driver after the reboot." >&2; exit 1; }
  apt-get install -yq "linux-headers-$(uname -r)" linux-headers-generic "nvidia-headless-$DRIVER" "nvidia-utils-$DRIVER"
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

echo "== CUDA compiler"
curl -fsSL -o /usr/share/keyrings/cuda.asc "$CUDA_REPO/3bf863cc.pub"
echo "$CUDA_KEY_SHA  /usr/share/keyrings/cuda.asc" | sha256sum -c -
echo "deb [signed-by=/usr/share/keyrings/cuda.asc] $CUDA_REPO /" > /etc/apt/sources.list.d/cuda.list
# This repository also carries newer drivers. Only the compiler may come from it.
printf 'Package: *\nPin: origin developer.download.nvidia.com\nPin-Priority: -1\n\nPackage: cuda-*-12-9 cuda-toolkit-*config-common\nPin: origin developer.download.nvidia.com\nPin-Priority: 500\n' > /etc/apt/preferences.d/cuda
apt-get update -q
apt-get install -yq cuda-nvcc-12-9 cuda-profiler-api-12-9

echo "== Model (27 GB, continues where it stopped), downloads while colibri is built"
fetch() {  # fetch FILE SHA256
  local to="$MODEL_HOME/models/$1"
  [ -f "$to" ] && return
  runuser -u colibri -- curl -fsSL --retry 5 -C - -o "$to.part" "$MODEL_URL/$1"
  echo "$2  $to.part" | sha256sum -c - || { rm -f "$to.part"; echo "$1: wrong checksum" >&2; exit 1; }
  mv "$to.part" "$to"
}
install -d -o colibri -g colibri "$MODEL_HOME/models"
fetch "$MODEL_NAME-00001-of-00002.gguf" "$MODEL_SHA_1" & part1=$!
fetch "$MODEL_NAME-00002-of-00002.gguf" "$MODEL_SHA_2" & part2=$!

echo "== colibri, built for this card"
SRC="$MODEL_HOME/src"
[ -d "$SRC" ] || runuser -u colibri -- git clone -q -c advice.detachedHead=false --depth 1 --branch "$COLIBRI_TAG" https://github.com/JustVugg/colibri "$SRC"
[ "$(runuser -u colibri -- git -C "$SRC" rev-parse HEAD)" = "$COLIBRI_COMMIT" ] || { echo "colibri: wrong commit" >&2; exit 1; }
runuser -u colibri -- env HOME="$MODEL_HOME" CUDA_HOME="$CUDA_HOME" CUDA_STATIC=1 make -j4 -C "$SRC/c" qwen38 CUDA=1 ARCH=native CUDA_ARCH=native
wait "$part1"
wait "$part2"
# Three quarters of the card's memory for the model, the rest for the phone agent's voice.
vram=$(nvidia-smi --query-gpu=memory.total --format=csv,noheader,nounits | head -1)
echo "COLIBRI_GPU_GB=$((vram * 3 / 4 / 1024))" > /etc/colibri-model.env

# The model starts before the rest is installed, so that a later failure does not hold it up.
install -m 644 "$HERE"/server/*.service /etc/systemd/system/
systemctl daemon-reload
systemctl enable --now colibri-model
fi
install -m 644 "$HERE"/server/*.service /etc/systemd/system/
systemctl daemon-reload

echo "== Hermes Agent"
install -d "$APP"
[ -x "$APP/venv/bin/python" ] || python3 -m venv "$APP/venv"
"$APP/venv/bin/pip" install -q "hermes-agent[messaging,mcp,voice]==$HERMES_VERSION" "av<16" trafilatura==2.4.0 pymupdf==2.3 "ddgs==$DDGS_VERSION"
if [ "$("$APP/node/bin/node" -v 2>/dev/null)" != "$NODE_VERSION" ]; then
  tarball=node-$NODE_VERSION-linux-x64.tar.xz
  curl -fsSL -o "/tmp/$tarball" "https://nodejs.org/dist/$NODE_VERSION/$tarball"
  echo "$NODE_SHA  /tmp/$tarball" | sha256sum -c -
  install -d "$APP/node"
  tar -xJf "/tmp/$tarball" -C "$APP/node" --strip-components=1 --no-same-owner
  rm "/tmp/$tarball"
fi

# Rules, settings and the confirmation plugin belong to root, so the assistant cannot switch them off.
install -d -o assistant -g assistant "$STATE/hermes" "$STATE/work"
install -d "$STATE/hermes/plugins/confirm_first" "$STATE/hermes/plugins/page_reader"
install -d -o root -g root "$STATE/hermes/hooks" "$STATE/hermes/scripts"
touch "$STATE/hermes/.env" && chown root:assistant "$STATE/hermes/.env" && chmod 640 "$STATE/hermes/.env"
install -m 644 "$HERE/config.yaml" "$HERE/SOUL.md" "$STATE/hermes/"
install -m 644 "$HERE"/plugin/confirm_first/{plugin.yaml,*.py} "$STATE/hermes/plugins/confirm_first/"
install -m 644 "$HERE"/plugin/page_reader/{plugin.yaml,__init__.py} "$STATE/hermes/plugins/page_reader/"
# Its own Python, so "pip install" works while it learns and cannot break Hermes.
[ -x "$STATE/tools/bin/python" ] || runuser -u assistant -- python3 -m venv "$STATE/tools"
runuser -u assistant -- "$STATE/tools/bin/pip" install -q requests beautifulsoup4 lxml pandas openpyxl python-docx python-pptx pymupdf reportlab matplotlib pillow pytesseract
# Fetched now, so the first voice note does not wait for 1.6 GB.
runuser -u assistant -- env HOME="$STATE" "$APP/venv/bin/python" -c 'from faster_whisper import WhisperModel; WhisperModel("large-v3-turbo", device="cpu", compute_type="int8")'

echo "== Laptop connection"
id laptop-link >/dev/null 2>&1 || useradd --system --create-home --home-dir /var/lib/laptop-link --shell /bin/sh laptop-link
usermod -p '*' laptop-link  # No password, but not "locked", which sshd would refuse.
install -d "$APP/laptop"
install -m 644 "$HERE"/laptop/{relay.py,link.py,tools.json} "$APP/laptop/"
echo 'd /run/laptop-link 2750 laptop-link assistant -' > /etc/tmpfiles.d/laptop-link.conf
systemd-tmpfiles --create /etc/tmpfiles.d/laptop-link.conf
printf 'Match User laptop-link\n  AuthorizedKeysFile /etc/ssh/laptop-link.keys\n  AuthenticationMethods publickey\n  ClientAliveInterval 15\n  ClientAliveCountMax 3\nMatch all\n' > /etc/ssh/sshd_config.d/60-laptop-link.conf
sshd -t && systemctl reload ssh

# Every hour: skills, memory and reminders, for the laptop to fetch. No conversations and no secrets.
cat > /etc/systemd/system/assistant-backup.service <<UNIT
[Unit]
Description=Copy of what the assistant learned
[Service]
Type=oneshot
ExecStart=/bin/bash -c 'cd $STATE/hermes && tar -cz --ignore-failed-read -f /var/lib/laptop-link/.new \$(ls -d skills memories cron 2>/dev/null) && chown laptop-link: /var/lib/laptop-link/.new && chmod 600 /var/lib/laptop-link/.new && mv /var/lib/laptop-link/.new /var/lib/laptop-link/learned.tar.gz'
UNIT
cat > /etc/systemd/system/assistant-backup.timer <<UNIT
[Unit]
Description=Copy of what the assistant learned, every hour
[Timer]
OnBootSec=5min
OnUnitActiveSec=1h
[Install]
WantedBy=timers.target
UNIT
systemctl daemon-reload
systemctl enable --now assistant-backup.timer
systemctl start assistant-backup || echo "Backup failed: journalctl -u assistant-backup" >&2

echo "== Browser"
# Google's own package: Chrome for Testing answers 403 on OVH servers in Frankfurt.
curl -fsSL -o /usr/share/keyrings/google-chrome.asc https://dl.google.com/linux/linux_signing_key.pub
echo "$CHROME_KEY_SHA  /usr/share/keyrings/google-chrome.asc" | sha256sum -c -
echo "deb [arch=amd64 signed-by=/usr/share/keyrings/google-chrome.asc] https://dl.google.com/linux/chrome/deb/ stable main" > /etc/apt/sources.list.d/google-chrome.list
apt-get update -q
apt-get install -yq google-chrome-stable
PATH="$APP/node/bin:$PATH" npm install -g --silent agent-browser@0.45.1

systemctl disable telegram-assistant-setup 2>/dev/null || true
if [ "${1:-}" = update ]; then
  systemctl try-restart telegram-assistant
  echo "Updated."
  exit 0
fi
echo "Installed. Last step: sudo bash $HERE/server/install.sh secrets"
