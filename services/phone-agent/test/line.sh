#!/usr/bin/env bash
# Two Asterisk exchanges on this machine, joined by a real SIP/RTP line (G.711). No outside connection.
set -euo pipefail
root="${1:?work folder}"
here="$(cd "$(dirname "$0")" && pwd)"
modules="$(asterisk -C /etc/asterisk/asterisk.conf -V >/dev/null; ls -d /usr/lib/*/asterisk/modules | head -1)"
make() { # name sip-port other-port rtp-start context
  local d="$root/$1"; mkdir -p "$d"/{etc,run,log,spool/outgoing,lib}
  cat > "$d/etc/asterisk.conf" <<C
[directories]
astetcdir => $d/etc
astmoddir => $modules
astvarlibdir => /var/lib/asterisk
astdbdir => $d/lib
astkeydir => $d/lib
astdatadir => /usr/share/asterisk
astagidir => $d/lib
astspooldir => $d/spool
astrundir => $d/run
astlogdir => $d/log
C
  printf '[modules]\nautoload=no\n' > "$d/etc/modules.conf"
  for m in res_sorcery_config res_sorcery_memory res_sorcery_astdb res_pjproject res_rtp_asterisk res_pjsip res_pjsip_session res_pjsip_sdp_rtp \
    res_pjsip_endpoint_identifier_ip res_pjsip_caller_id res_pjsip_pubsub res_http_websocket chan_pjsip codec_alaw codec_ulaw res_audiosocket app_audiosocket pbx_config pbx_spool app_dial; do
    echo "load => $m.so" >> "$d/etc/modules.conf"; done
  printf '[general]\nrtpstart=%s\nrtpend=%s\n' "$4" "$(($4+50))" > "$d/etc/rtp.conf"
  printf '[logfiles]\nfull => notice,warning,error,verbose\n' > "$d/etc/logger.conf"
  cat > "$d/etc/pjsip.conf" <<C
[transport]
type=transport
protocol=udp
bind=127.0.0.1:$2
[line]
type=aor
contact=sip:127.0.0.1:$3
[line]
type=endpoint
context=$5
disallow=all
allow=alaw
aors=line
direct_media=no
[line]
type=identify
endpoint=line
match=127.0.0.1
C
}
make agent 5160 5170 11000 incoming-blocked
make office 5170 5160 12000 office
cp "$here/../asterisk/extensions.conf" "$root/agent/etc/extensions.conf"
cat > "$root/office/etc/extensions.conf" <<'C'
[office]
exten => _[+0-9]X.,1,Answer()
 same => n,AudioSocket(11111111-2222-3333-4444-555555555555,127.0.0.1:9093)
 same => n,Hangup()
C
for n in agent office; do asterisk -C "$root/$n/etc/asterisk.conf" -F -g < /dev/null > "$root/$n/log/start.log" 2>&1; done
for n in agent office; do
  for _ in $(seq 50); do asterisk -C "$root/$n/etc/asterisk.conf" -rx "core waitfullybooted" >/dev/null 2>&1 && break; sleep 0.2; done
  asterisk -C "$root/$n/etc/asterisk.conf" -rx "pjsip show endpoints" | grep -A1 "Endpoint:  line"
done
