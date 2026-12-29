#!/bin/bash
# Prints one script that holds everything, for the "post-installation script" field when the server is created:
#   bash make-bundle.sh > assistant-setup.sh
# It contains no secrets. The bot token is typed on the server afterwards: install.sh secrets
set -euo pipefail
cd "$(dirname "$0")/.."
cat <<'HEAD'
#!/bin/bash
set -euo pipefail
exec > >(tee -a /var/log/telegram-assistant-setup.log) 2>&1
install -d /opt/telegram-assistant/src
base64 -d <<'DATA' | tar -xz -C /opt/telegram-assistant/src
HEAD
tar -cz --exclude=__pycache__ config.yaml SOUL.md laptop plugin server | base64
cat <<'TAIL'
DATA
exec bash /opt/telegram-assistant/src/server/install.sh "$@"
TAIL
