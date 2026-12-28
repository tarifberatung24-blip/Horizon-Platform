#!/usr/bin/env bash
# Sets the phone agent up on Ubuntu 24.04 with an NVIDIA card: hearing, voices, Asterisk and the agent itself.
# Run as root in a copy of this folder. Everything listens on 127.0.0.1 only. Running it again is safe.
#   bash install.sh
# Afterwards put the settings with secrets into /etc/phone-agent.env (see the end) and start phone-agent.
set -euo pipefail
here="$(cd "$(dirname "$0")" && pwd)"
app=/opt/phone-agent
zonos_commit=9d9dfaa

apt-get update -q
DEBIAN_FRONTEND=noninteractive apt-get install -yq asterisk python3-venv git curl cmake build-essential pkg-config libssl-dev ffmpeg
if ! command -v node >/dev/null || [ "$(node -p 'process.versions.node.split(".")[0]')" -lt 22 ]; then
  curl -fsSL https://deb.nodesource.com/setup_22.x | bash -
  DEBIAN_FRONTEND=noninteractive apt-get install -yq nodejs
fi
id phone-agent >/dev/null 2>&1 || useradd --system --home "$app" --shell /usr/sbin/nologin --groups asterisk phone-agent
install -d "$app"/{agent,voices} && install -d -o phone-agent -m 700 "$app/calls" "$app/cache"
cp -r "$here"/. "$app/agent/"

[ -x "$app/venv/bin/python" ] || python3 -m venv "$app/venv"
"$app/venv/bin/pip" install -q -r "$here/requirements.txt" "huggingface_hub[cli]"
(cd "$app/voices" && "$app/venv/bin/python" -m piper.download_voices bg_BG-dimitar-medium)

# The German voice: ZONOS3-Mini on the graphics card.
if [ ! -x "$app/zonos/servers/ggml/build-cuda/zonos3-server" ]; then
  command -v nvcc >/dev/null || DEBIAN_FRONTEND=noninteractive apt-get install -yq --no-install-recommends nvidia-cuda-toolkit
  command -v cargo >/dev/null || DEBIAN_FRONTEND=noninteractive apt-get install -yq rustup
  command -v rustup >/dev/null && rustup default stable
  [ -d "$app/zonos/.git" ] || git clone -q https://github.com/Zyphra/ZONOS3-Mini "$app/zonos"
  git -C "$app/zonos" checkout -q "$zonos_commit"
  git -C "$app/zonos" submodule update -q --init servers/ggml/ggml third_party/zyphra-textnorm
  cd "$app/zonos/servers/ggml"
  cmake -B build-cuda -DGGML_CUDA=ON -DCMAKE_BUILD_TYPE=Release
  cmake --build build-cuda -j "$(nproc)" --target zonos3-server
fi
cd "$app/zonos/servers/ggml"
"$app/venv/bin/hf" download Zyphra/ZONOS3-Mini gguf/backbone-ptq.gguf gguf/zac-keep2.gguf gguf/spk-encoder.gguf --local-dir .
"$app/venv/bin/hf" download Zyphra/ZONOS3-Mini --include 'gguf/voices/*' --local-dir .

unit() { # name, folder, command
  cat > "/etc/systemd/system/$1.service" <<U
[Unit]
After=network-online.target
[Service]
User=phone-agent
WorkingDirectory=$2
Environment=HF_HOME=$app/cache HOME=$app/cache
EnvironmentFile=-/etc/phone-agent.env
ExecStart=$3
Restart=on-failure
RestartSec=3
NoNewPrivileges=yes
ProtectSystem=full
[Install]
WantedBy=multi-user.target
U
}
unit phone-hearing "$app/agent" "$app/venv/bin/python stt_server.py 8100"
unit phone-voice "$app/zonos/servers/ggml" "$app/zonos/servers/ggml/build-cuda/zonos3-server gguf/backbone-ptq.gguf --tts-default-voices-dir gguf/voices --host 127.0.0.1 --port 1919"
unit phone-voice-bg "$app/voices" "$app/venv/bin/python -m piper.http_server --host 127.0.0.1 -m bg_BG-dimitar-medium.onnx --port 8103"
unit phone-agent "$app/agent" "$(command -v node) server.mjs"

if [ ! -f /etc/phone-agent.env ]; then
  install -o root -g phone-agent -m 640 /dev/null /etc/phone-agent.env
  cat > /etc/phone-agent.env <<U
STT_URL=http://127.0.0.1:8100/v1
TTS_KIND=zonos
TTS_URL=http://127.0.0.1:1919
TTS_VOICE=default_1e94715774dd144e
TTS_URL_BG=http://127.0.0.1:8103
AGENT_DATA_DIR=$app/calls
# Still to fill in: LLM_URL, LLM_MODEL, LLM_KEY, LLM_EXTRA, PHONE_AGENT_TOKEN, ALLOWED_NUMBERS
U
fi
systemctl daemon-reload
systemctl enable -q --now phone-hearing phone-voice phone-voice-bg
echo "installed; fill in /etc/phone-agent.env, then: systemctl enable --now phone-agent"
