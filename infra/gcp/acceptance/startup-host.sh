#!/usr/bin/env bash
set -euo pipefail
exec > >(systemd-cat -t aione-acceptance-bootstrap) 2>&1
# New dedicated host only; no production disks or credentials are accepted.
device=/dev/disk/by-id/google-aione-acceptance-data
mountpoint=/srv/aione-acceptance
for attempt in $(seq 1 60); do test -b "$device" && break; sleep 2; done
test -b "$device"
fstype=$(blkid -s TYPE -o value "$device" || true)
if test -z "$fstype"; then
 test -z "$(lsblk -nr -o MOUNTPOINT "$device")"
 mkfs.ext4 -L aione-acceptance-data "$device"
else
 test "$fstype" = ext4
fi
mkdir -p "$mountpoint"
uuid=$(blkid -s UUID -o value "$device")
grep -q "UUID=$uuid " /etc/fstab || printf 'UUID=%s %s ext4 defaults,nofail 0 2\n' "$uuid" "$mountpoint" >> /etc/fstab
mountpoint -q "$mountpoint" || mount "$mountpoint"
install -d -m 0750 "$mountpoint"/{releases,state,isolated-product-files,backups,logs,docker}
export DEBIAN_FRONTEND=noninteractive
if ! command -v docker >/dev/null || ! command -v jq >/dev/null || ! command -v unzip >/dev/null; then
 apt-get update
 apt-get install -y docker.io ca-certificates curl python3 jq unzip
fi
install -d /etc/docker /etc/systemd/journald.conf.d
if ! test -e /etc/docker/daemon.json; then
 printf '%s\n' '{"data-root":"/srv/aione-acceptance/docker","log-driver":"json-file","log-opts":{"max-size":"10m","max-file":"3"}}' > /etc/docker/daemon.json
fi
printf '[Journal]\nSystemMaxUse=250M\nMaxRetentionSec=14day\n' > /etc/systemd/journald.conf.d/aione-acceptance.conf
systemctl restart systemd-journald
systemctl enable docker
systemctl start docker
printf 'Dedicated acceptance host bootstrap complete; no application data imported.\n'
