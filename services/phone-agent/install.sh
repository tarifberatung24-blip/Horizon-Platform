#!/usr/bin/env bash
# Sets the phone agent up on Ubuntu 24.04 with an NVIDIA card: hearing, voices, Asterisk and the agent itself.
# Run as root in a copy of this folder. Everything listens on 127.0.0.1 only. Running it again is safe.
#   bash install.sh
#   bash install.sh secrets     (asks for the OVH AI Endpoints key, checks it and starts the agent)
set -euo pipefail
export HOME=/root
here="$(cd "$(dirname "$0")" && pwd)"
app=/opt/phone-agent
zonos_commit=9d9dfaa
settings=/etc/phone-agent.env

[ "$(id -u)" = 0 ] || { echo "Run as root: sudo bash $0" >&2; exit 1; }

if [ "${1:-}" = secrets ]; then
  read -rsp "OVH AI Endpoints key (stays hidden): " key; echo
  [[ $key =~ ^[A-Za-z0-9._~+/=-]{20,}$ ]] || { echo "This does not look like a key. Nothing saved." >&2; exit 1; }
  url=$(sed -n 's/^LLM_URL=//p' "$settings")
  model=$(sed -n 's/^LLM_MODEL=//p' "$settings")
  # The key goes to curl over a pipe, so it never shows up in the process list.
  code=$(printf 'header = "authorization: Bearer %s"\n' "$key" | curl -sS -o /dev/null -w '%{http_code}' --config - -H 'content-type: application/json' \
    -d "{\"model\":\"$model\",\"max_tokens\":5,\"reasoning_effort\":\"none\",\"messages\":[{\"role\":\"user\",\"content\":\"Hallo\"}]}" "$url/chat/completions")
  [ "$code" = 200 ] || { echo "OVH refused the key (HTTP $code). Nothing saved." >&2; exit 1; }
  sed -i '/^LLM_KEY=/d' "$settings"
  printf 'LLM_KEY=%s\n' "$key" >> "$settings"
  systemctl enable -q phone-agent
  systemctl restart phone-agent
  echo "Saved, the key works."
  exit 0
fi

nvidia-smi >/dev/null || { echo "No working NVIDIA driver." >&2; exit 1; }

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

# The Asterisk package starts itself on all addresses with its sample settings. It stays off until the phone line is set up.
systemctl disable -q --now asterisk

# The German voice: ZONOS3-Mini on the graphics card. Its build is made for one card generation (70 = V100).
arch=$(nvidia-smi --query-gpu=compute_cap --format=csv,noheader | head -1 | tr -d '. ')
[[ $arch =~ ^[0-9]+$ ]] || { echo "Unknown NVIDIA card generation: $arch" >&2; exit 1; }
build="build-cuda-$arch"
if [ ! -x "$app/zonos/servers/ggml/$build/zonos3-server" ]; then
  if ! command -v nvcc >/dev/null; then
    # The compiler must not replace the driver that already works.
    if apt-get install -s --no-install-recommends nvidia-cuda-toolkit | grep -E '^(Inst|Remv) (nvidia-(driver|headless|dkms|kernel|utils|compute|firmware)|libnvidia-(compute|cfg|gpucomp))'; then
      echo "nvidia-cuda-toolkit would change the NVIDIA driver, stopped." >&2; exit 1
    fi
    DEBIAN_FRONTEND=noninteractive apt-get install -yq --no-install-recommends nvidia-cuda-toolkit
  fi
  command -v cargo >/dev/null || DEBIAN_FRONTEND=noninteractive apt-get install -yq rustup
  command -v rustup >/dev/null && rustup default stable
  [ -d "$app/zonos/.git" ] || git clone -q https://github.com/Zyphra/ZONOS3-Mini "$app/zonos"
  git -C "$app/zonos" checkout -q "$zonos_commit"
  git -C "$app/zonos" submodule update -q --init servers/ggml/ggml third_party/zyphra-textnorm
  cd "$app/zonos/servers/ggml"
  cmake -B "$build" -DGGML_CUDA=ON -DCMAKE_CUDA_ARCHITECTURES="$arch" -DCMAKE_BUILD_TYPE=Release
  cmake --build "$build" -j "$(nproc)" --target zonos3-server
fi
cd "$app/zonos/servers/ggml"
"$app/venv/bin/hf" download Zyphra/ZONOS3-Mini gguf/backbone-ptq.gguf gguf/zac-keep2.gguf gguf/spk-encoder.gguf --local-dir .
"$app/venv/bin/hf" download Zyphra/ZONOS3-Mini --include 'gguf/voices/German/*' --local-dir .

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
unit phone-voice "$app/zonos/servers/ggml" "$app/zonos/servers/ggml/$build/zonos3-server gguf/backbone-ptq.gguf --gpu --tts-default-voices-dir gguf/voices/German --host 127.0.0.1 --port 1919"
unit phone-voice-bg "$app/voices" "$app/venv/bin/python -m piper.http_server --host 127.0.0.1 -m bg_BG-dimitar-medium.onnx --port 8103"
unit phone-agent "$app/agent" "$(command -v node) server.mjs"

if [ ! -f "$settings" ]; then
  install -o root -g phone-agent -m 640 /dev/null "$settings"
  cat > "$settings" <<U
STT_URL=http://127.0.0.1:8100/v1
TTS_KIND=zonos
TTS_URL=http://127.0.0.1:1919
TTS_VOICE=default_1e94715774dd144e
TTS_URL_BG=http://127.0.0.1:8103
AGENT_DATA_DIR=$app/calls
LLM_URL=https://oai.endpoints.kepler.ai.cloud.ovh.net/v1
LLM_MODEL=Qwen3.8-27B
LLM_EXTRA='{"reasoning_effort":"none"}'
PHONE_AGENT_TOKEN=$(openssl rand -hex 32)
# No number can be called until it is listed here, separated by commas.
ALLOWED_NUMBERS=
U
fi
systemctl daemon-reload
systemctl enable -q phone-hearing phone-voice phone-voice-bg
systemctl restart phone-hearing phone-voice phone-voice-bg
echo "Installed. Last step: sudo bash $here/install.sh secrets"
