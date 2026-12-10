#!/usr/bin/env bash
set -euo pipefail
test "$(id -u)" = 0
test "$(hostname)" = aione-acceptance
root=/srv/aione-acceptance
mountpoint -q "$root"
source_dir=$(cd "$(dirname "$0")" && pwd)
install -d -m 0750 "$root/bin"
install -m 0750 "$source_dir/backup-isolated-erp.sh" "$root/bin/backup-isolated-erp.sh"
cat > /etc/systemd/system/aione-acceptance-backup.service <<'UNIT'
[Unit]
Description=AIONE isolated ERP logical backup
After=docker.service
Requires=docker.service
RequiresMountsFor=/srv/aione-acceptance
[Service]
Type=oneshot
ExecStart=/srv/aione-acceptance/bin/backup-isolated-erp.sh
TimeoutStartSec=30min
UMask=0077
Nice=10
UNIT
cat > /etc/systemd/system/aione-acceptance-backup.timer <<'UNIT'
[Unit]
Description=AIONE candidate backup before the daily persistent disk snapshot
[Timer]
OnCalendar=*-*-* 17:30:00 UTC
Persistent=true
RandomizedDelaySec=60
[Install]
WantedBy=timers.target
UNIT
systemctl daemon-reload
systemctl enable --now aione-acceptance-backup.timer
systemctl list-timers aione-acceptance-backup.timer --no-pager
