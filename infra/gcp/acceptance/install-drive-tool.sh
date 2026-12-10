#!/usr/bin/env bash
# Candidate-only pinned binary. Distribution SHA256 must pass before execution.
set -euo pipefail
test "$(id -u)" = 0
test "$(hostname)" = aione-acceptance
root=/srv/aione-acceptance
mountpoint -q "$root"
version=1.76.0
archive="rclone-v${version}-linux-amd64.zip"
work=$(mktemp -d /tmp/aione-rclone.XXXXXX)
cd "$work"
curl --fail --silent --show-error --proto '=https' --tlsv1.2 -O "https://downloads.rclone.org/v${version}/${archive}"
curl --fail --silent --show-error --proto '=https' --tlsv1.2 -O "https://downloads.rclone.org/v${version}/SHA256SUMS"
awk -v name="$archive" '$2 == name {print}' SHA256SUMS > selected.sha256
test "$(wc -l < selected.sha256)" = 1
sha256sum -c selected.sha256
unzip -q "$archive"
target="$root/tools/rclone-v${version}"
install -d -m 755 "$target"
install -m 755 "rclone-v${version}-linux-amd64/rclone" "$target/rclone"
install -m 644 selected.sha256 "$target/distribution.sha256"
"$target/rclone" version
