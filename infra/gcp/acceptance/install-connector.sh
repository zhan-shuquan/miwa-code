#!/usr/bin/env bash
set -euo pipefail
test "$(id -u)" = 0
test "$(hostname)" = aione-acceptance
test "${1:-}" = --prepare
root=/srv/aione-acceptance
mountpoint -q "$root"
release=${2:?Provide reviewed immutable release directory}
[[ "$release" =~ ^/srv/aione-acceptance/releases/[a-f0-9]{40}$ ]]
test -f "$release/infra/gcp/acceptance/connector-worker.mjs"
test -f "$root/config/connector.json"
test -x /usr/local/bin/node
/usr/local/bin/node --check "$release/infra/gcp/acceptance/connector-worker.mjs"
install -d -m 0700 "$root/logs" "$root/isolated-file-state"
cat > /etc/systemd/system/aione-acceptance-worker.service <<UNIT
[Unit]
Description=AIONE isolated acceptance connector
After=network-online.target docker.service
Wants=network-online.target
Requires=docker.service
RequiresMountsFor=$root
StartLimitIntervalSec=300
StartLimitBurst=10
[Service]
Type=simple
WorkingDirectory=$release
ExecStart=/usr/local/bin/node $release/infra/gcp/acceptance/connector-worker.mjs
Restart=on-failure
RestartSec=15
UMask=0077
NoNewPrivileges=true
PrivateTmp=true
ProtectHome=true
ProtectSystem=strict
ReadWritePaths=$root
Environment=NODE_ENV=production
StandardOutput=journal
StandardError=journal
SyslogIdentifier=aione-acceptance-worker
[Install]
WantedBy=multi-user.target
UNIT
systemctl daemon-reload
# Start only after the old candidate consumer is stopped and one-shot acceptance passes.
printf 'Prepared connector service; not enabled or started.\n'
