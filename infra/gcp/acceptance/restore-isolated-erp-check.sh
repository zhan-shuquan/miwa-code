#!/usr/bin/env bash
set -euo pipefail
umask 077
root=/srv/aione-acceptance
test "$(hostname)" = aione-acceptance
mountpoint -q "$root"
backup=${1:?Explicit backup directory required}
backup=$(realpath -e "$backup")
case "$backup" in "$root"/backups/*) ;; *) exit 2;; esac
test -f "$backup/COMPLETE"
(cd "$backup" && sha256sum -c SHA256SUMS)
name="aione-acceptance-restore-$(date -u +%Y%m%d%H%M%S)"
# Never restore over the active ERP or reuse an existing database volume.
! docker container inspect "$name" >/dev/null 2>&1
docker run -d --name "$name" --network=none --label environment=acceptance \
 --env-file "$root/secrets/erp.env" mariadb:11.8 >/dev/null
trap 'docker stop "$name" >/dev/null' EXIT
test "$(docker inspect -f '{{.HostConfig.NetworkMode}}' "$name")" = none
for attempt in $(seq 1 60); do
 if docker exec "$name" sh -c 'mariadb -uroot -p"$MARIADB_ROOT_PASSWORD" -e "SELECT 1"' >/dev/null 2>&1; then break; fi
 sleep 2
done
# mysqladmin ping can succeed despite failed authentication; require a query.
docker exec "$name" sh -c 'mariadb -uroot -p"$MARIADB_ROOT_PASSWORD" -e "SELECT 1"' >/dev/null
gzip -dc "$backup/erp.sql.gz" | docker exec -i "$name" sh -c 'exec mariadb -uroot -p"$MARIADB_ROOT_PASSWORD"'
docker exec "$name" sh -c 'mariadb -uroot -p"$MARIADB_ROOT_PASSWORD" -N -e "SELECT COUNT(*) FROM information_schema.tables WHERE table_schema=CHAR(114,101,115,116,111,114,101,95,118,101,114,105,102,121); SELECT COUNT(*) FROM restore_verify.\`tabItem\`;"'
printf 'Restore database verified; isolated container retained stopped for review: %s\n' "$name"
