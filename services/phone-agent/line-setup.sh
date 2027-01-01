#!/usr/bin/env bash
# Connects the installed phone agent to a phone line. Run on the server, in a real terminal:
#   sudo bash line-setup.sh          easybell SIP trunk
#   sudo bash line-setup.sh phone    an Android phone running Voice SIP Agent, reached over Tailscale only
# It asks for the SIP data, which stays on the server: nothing is printed, logged or put in the repository.
# Asterisk runs as its own service (phone-line) under the agent's user and takes no incoming calls.
set -euo pipefail

mode=${1:-easybell}
[ "$mode" = easybell ] || [ "$mode" = phone ] || { echo "Use: sudo bash $0 [phone]" >&2; exit 1; }

etc=${PHONE_LINE_ETC:-/etc/phone-line}
app=${PHONE_LINE_APP:-/opt/phone-agent}
settings=${PHONE_AGENT_ENV:-/etc/phone-agent.env}
provider=${PHONE_LINE_PROVIDER:-voip.easybell.de}
user=${PHONE_LINE_USER:-phone-agent}
test=${PHONE_LINE_TEST:-}
here="$(cd "$(dirname "$0")" && pwd)"

[ -n "$test" ] || [ "$(id -u)" = 0 ] || { echo "Run as root: sudo bash $0" >&2; exit 1; }
[ -f "$settings" ] || { echo "The phone agent is not installed ($settings is missing)." >&2; exit 1; }
modules="$(ls -d /usr/lib/*/asterisk/modules | head -1)"

# +49..., 0049... and 0... mean the same German number. Spaces, dashes and slashes are dropped.
international() {
  local n
  n=$(printf '%s' "$1" | tr -d ' ()/-')
  case "$n" in
    +*) n=${n#+} ;;
    00*) n=${n#00} ;;
    0*) n=49${n#0} ;;
    *) return 1 ;;
  esac
  [[ $n =~ ^[1-9][0-9]{6,14}$ ]] || return 1
  printf '%s' "$n"
}

if [ "$mode" = phone ]; then
  bind=${PHONE_LINE_BIND:-$(tailscale ip -4 2>/dev/null | head -1 || true)}
  [ -n "$bind" ] || { echo "Tailscale is not connected on this server (sudo tailscale up). Nothing changed." >&2; exit 1; }
  read -rsp "Choose a password for the phone, at least 12 characters (stays hidden): " sip_password; echo
  [ ${#sip_password} -ge 12 ] || { echo "The password is too short. Nothing changed." >&2; exit 1; }
else
  read -rp "SIP user name (from my.easybell): " sip_user
  [[ $sip_user =~ ^[A-Za-z0-9._+-]{3,64}$ ]] || { echo "This is not a SIP user name. Nothing changed." >&2; exit 1; }
  read -rsp "SIP password (stays hidden): " sip_password; echo
  [ -n "$sip_password" ] || { echo "No password. Nothing changed." >&2; exit 1; }
  read -rp "Your easybell phone number, e.g. 030 1234567: " own
  own=$(international "$own") || { echo "This is not a phone number. Nothing changed." >&2; exit 1; }
fi
read -rp "Your own number for the test calls, e.g. 0170 1234567: " tester
tester=$(international "$tester") || { echo "This is not a phone number. Nothing changed." >&2; exit 1; }

# In an Asterisk file ";" starts a comment unless a "\" stands before it.
password=${sip_password//;/\\;}

install -d -m 750 "$etc"
install -d "$app/line"/{run,log,lib,spool,spool/outgoing}

cat > "$etc/asterisk.conf" <<C
[directories]
astetcdir => $etc
astmoddir => $modules
astvarlibdir => /var/lib/asterisk
astdbdir => $app/line/lib
astkeydir => $app/line/lib
astdatadir => /usr/share/asterisk
astagidir => $app/line/lib
astspooldir => $app/line/spool
astrundir => $app/line/run
astlogdir => $app/line/log
C
{
  printf '[modules]\nautoload=no\n'
  for m in res_sorcery_config res_sorcery_memory res_sorcery_astdb res_pjproject res_rtp_asterisk res_pjsip res_pjsip_session res_pjsip_sdp_rtp \
    res_pjsip_outbound_authenticator_digest res_pjsip_outbound_registration res_pjsip_authenticator_digest res_pjsip_registrar \
    res_pjsip_endpoint_identifier_user res_pjsip_nat res_pjsip_caller_id res_pjsip_pubsub \
    chan_pjsip codec_alaw codec_ulaw res_audiosocket app_audiosocket pbx_config pbx_spool; do
    echo "load => $m.so"
  done
} > "$etc/modules.conf"
printf '[general]\nrtpstart=10000\nrtpend=10100\n' > "$etc/rtp.conf"
printf '[logfiles]\nconsole => notice,warning,error\n' > "$etc/logger.conf"
cp "$here/asterisk/extensions.conf" "$etc/extensions.conf"
(
  umask 077
  if [ "$mode" = phone ]; then
    # The phone signs in as "line". Nothing listens outside the Tailscale address, and its own calls are refused.
    cat > "$etc/pjsip.conf" <<C
[transport-udp]
type=transport
protocol=udp
bind=$bind

[line]
type=endpoint
context=incoming-blocked
disallow=all
allow=alaw,ulaw
auth=line-auth
aors=line
direct_media=no
force_rport=yes
rtp_symmetric=yes

[line-auth]
type=auth
auth_type=userpass
username=line
password=$password

[line]
type=aor
max_contacts=1
remove_existing=yes
C
  else
    cat > "$etc/pjsip.conf" <<C
[transport-udp]
type=transport
protocol=udp
bind=${PHONE_LINE_BIND:-0.0.0.0}

[line]
type=registration
outbound_auth=line-auth
server_uri=sip:$provider
client_uri=sip:00$own@$provider
contact_user=$own
retry_interval=60
forbidden_retry_interval=600

[line-auth]
type=auth
auth_type=userpass
username=$sip_user
password=$password

[line]
type=aor
contact=sip:$provider

[line]
type=endpoint
context=incoming-blocked
disallow=all
allow=alaw
outbound_auth=line-auth
aors=line
from_user=00$own
from_domain=${provider%%:*}
send_pai=yes
direct_media=no
force_rport=yes
rtp_symmetric=yes
C
  fi
)

if [ -z "$test" ]; then
  chown -R root:"$user" "$etc"; chmod 640 "$etc"/*.conf
  chown -R "$user": "$app/line"
  cat > /etc/systemd/system/phone-line.service <<U
[Unit]
After=network-online.target tailscaled.service
[Service]
User=$user
ExecStart=/usr/sbin/asterisk -C $etc/asterisk.conf -f
Restart=on-failure
RestartSec=5
NoNewPrivileges=yes
ProtectSystem=full
[Install]
WantedBy=multi-user.target
U
  systemctl daemon-reload
  systemctl enable -q phone-line
  systemctl restart phone-line
else
  asterisk -C "$etc/asterisk.conf" -F
fi

if [ "$mode" = phone ]; then
  echo "Now enter in the phone app: PBX host $bind, transport UDP, user line, the same password. Waiting..."
  wait=${PHONE_LINE_WAIT:-300}
else
  echo "Waiting for the provider..."
  wait=${PHONE_LINE_WAIT:-30}
fi
state=
for _ in $(seq "$wait"); do
  if [ "$mode" = phone ]; then
    asterisk -C "$etc/asterisk.conf" -rx "pjsip show contacts" 2>/dev/null | grep -q "Contact:  line/sip:" && state=Registered
  else
    state=$(asterisk -C "$etc/asterisk.conf" -rx "pjsip show registrations" 2>/dev/null | grep -oE "Registered|Rejected|Unregistered" | head -1 || true)
  fi
  [ "$state" = Registered ] && break
  [ "$state" = Rejected ] && break
  sleep 1
done
if [ "$state" != Registered ]; then
  # Do not keep knocking with wrong data: a provider may block the account.
  if [ -z "$test" ]; then systemctl disable -q --now phone-line; else asterisk -C "$etc/asterisk.conf" -rx "core stop now" >/dev/null; fi
  echo "The line did not register (${state:-no answer}). Check the data and run this again. The agent was not changed." >&2
  exit 1
fi

# Only the test number may be dialled, written in any of the usual ways.
allowed="+$tester,00$tester"
[[ $tester == 49* ]] && allowed="$allowed,0${tester#49}"
sed -i '/^ALLOWED_NUMBERS=/d;/^ASTERISK_SPOOL=/d' "$settings"
printf 'ASTERISK_SPOOL=%s\nALLOWED_NUMBERS=%s\n' "$app/line/spool/outgoing" "$allowed" >> "$settings"
[ -n "$test" ] || systemctl restart phone-agent
echo "Done. The line is registered and the agent may call only your test number."
