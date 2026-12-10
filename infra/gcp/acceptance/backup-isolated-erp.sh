#!/usr/bin/env bash
set -euo pipefail
umask 077
root=/srv/aione-acceptance
test "$(hostname)" = aione-acceptance
mountpoint -q "$root"
test "$(docker inspect -f '{{.HostConfig.NetworkMode}}' aione-selection-candidate-db)" = none
exec 9>"$root/backups/.lock"
flock -n 9 || exit 0
stamp=$(date -u +%Y%m%dT%H%M%SZ)
target="$root/backups/$stamp"
install -d -m 0700 "$target"
# Stop claims while taking the logical database + sites + connector state backup.
# This affects only the dedicated candidate worker.
was_active=false
if systemctl is-active --quiet aione-acceptance-worker; then
 was_active=true
 systemctl stop aione-acceptance-worker
fi
trap 'if $was_active; then systemctl start aione-acceptance-worker; fi' EXIT
docker exec aione-selection-candidate-db sh -c 'exec mariadb-dump -uroot -p"$MARIADB_ROOT_PASSWORD" --single-transaction --routines --events --databases restore_verify' | gzip > "$target/erp.sql.gz.partial"
gzip -t "$target/erp.sql.gz.partial"
mv "$target/erp.sql.gz.partial" "$target/erp.sql.gz"
docker exec --user 0 aione-selection-candidate-erp tar -C /home/frappe/frappe-bench -czf - sites > "$target/sites.tar.gz.partial"
gzip -t "$target/sites.tar.gz.partial"
mv "$target/sites.tar.gz.partial" "$target/sites.tar.gz"
paths=(state isolated-product-files secrets)
for optional in isolated-file-state config; do
 test ! -d "$root/$optional" || paths+=("$optional")
done
tar -C "$root" -czf "$target/worker-files.tar.gz.partial" "${paths[@]}"
gzip -t "$target/worker-files.tar.gz.partial"
mv "$target/worker-files.tar.gz.partial" "$target/worker-files.tar.gz"
docker inspect --format '{{.Image}}' aione-selection-candidate-erp > "$target/erp-image.txt"
(cd "$target" && sha256sum erp.sql.gz sites.tar.gz worker-files.tar.gz erp-image.txt > SHA256SUMS)
date -u +%FT%TZ > "$target/COMPLETE"
logger -t aione-acceptance-backup "Isolated ERP backup completed: $stamp"
# No automatic deletion until a restore drill and retention policy are verified.
