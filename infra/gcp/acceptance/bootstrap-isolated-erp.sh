#!/usr/bin/env bash
set -euo pipefail
# Empty candidate ERP only. No database restore, production credentials or ports.
test "$(id -u)" = 0
test "${1:-}" = --initialize-empty
root=/srv/aione-acceptance
mountpoint -q "$root"
test "$(hostname)" = aione-acceptance
image=${AIONE_ISOLATED_ERP_IMAGE:?Set a locally built, reviewed image ID}
[[ "$image" =~ ^sha256:[a-f0-9]{64}$ ]]
docker image inspect "$image" >/dev/null
install -d -m 0700 "$root/secrets"
if ! test -e "$root/secrets/erp.env"; then
  umask 077
  python3 - "$root/secrets/erp.env" <<'PY'
import secrets,sys
with open(sys.argv[1],'x') as f:
    f.write('MARIADB_ROOT_PASSWORD='+secrets.token_hex(32)+'\n')
    f.write('AIONE_ISOLATED_ADMIN_PASSWORD='+secrets.token_hex(32)+'\n')
PY
fi
for volume in erp-db erp-sites erp-logs; do
 docker volume inspect "aione-acceptance-$volume" >/dev/null 2>&1 || docker volume create --label environment=acceptance "aione-acceptance-$volume" >/dev/null
done
if ! docker container inspect aione-selection-candidate-db >/dev/null 2>&1; then
 docker run -d --name aione-selection-candidate-db --label environment=acceptance --restart=unless-stopped \
  --network=none --env-file "$root/secrets/erp.env" \
  --mount type=volume,src=aione-acceptance-erp-db,dst=/var/lib/mysql \
  mariadb:11.8 --character-set-server=utf8mb4 --collation-server=utf8mb4_unicode_ci >/dev/null
fi
test "$(docker inspect -f '{{.HostConfig.NetworkMode}}' aione-selection-candidate-db)" = none
for port in 11000 13000; do
 name="aione-acceptance-redis-$port"
 if ! docker container inspect "$name" >/dev/null 2>&1; then
  docker run -d --name "$name" --label environment=acceptance --restart=unless-stopped \
   --network=container:aione-selection-candidate-db redis:7-alpine redis-server --port "$port" --bind 127.0.0.1 --save '' --appendonly no >/dev/null
 fi
done
if ! docker container inspect aione-selection-candidate-erp >/dev/null 2>&1; then
 docker run -d --name aione-selection-candidate-erp --label environment=acceptance --restart=unless-stopped \
  --network=container:aione-selection-candidate-db --env-file "$root/secrets/erp.env" \
  --mount type=volume,src=aione-acceptance-erp-sites,dst=/home/frappe/frappe-bench/sites \
  --mount type=volume,src=aione-acceptance-erp-logs,dst=/home/frappe/frappe-bench/logs \
  --entrypoint sleep "$image" infinity >/dev/null
fi
for attempt in $(seq 1 60); do
 if docker exec aione-selection-candidate-db sh -c 'mariadb-admin ping -uroot -p"$MARIADB_ROOT_PASSWORD" --silent' >/dev/null 2>&1; then break; fi
 sleep 2
done
docker exec aione-selection-candidate-db sh -c 'mariadb-admin ping -uroot -p"$MARIADB_ROOT_PASSWORD" --silent' >/dev/null
docker exec -i -w /home/frappe/frappe-bench aione-selection-candidate-erp env/bin/python - <<'PY'
import os,json,pathlib,subprocess,time,MySQLdb
def run(args):
 result=subprocess.run(args)
 if result.returncode: raise RuntimeError('Isolated ERP setup command failed; credential arguments omitted')
connection=None
for attempt in range(120):
 try:
  connection=MySQLdb.connect(host='127.0.0.1',user='root',passwd=os.environ['MARIADB_ROOT_PASSWORD'],connect_timeout=3);break
 except MySQLdb.OperationalError: time.sleep(2)
if connection is None: raise RuntimeError('Isolated database TCP readiness timed out')
with connection.cursor() as cursor:
 cursor.execute("SELECT COUNT(*) FROM information_schema.tables WHERE table_schema='restore_verify'")
 tables=cursor.fetchone()[0]
connection.close()
sites=pathlib.Path('sites')
cfg={'db_host':'127.0.0.1','redis_cache':'redis://127.0.0.1:13000','redis_queue':'redis://127.0.0.1:11000','redis_socketio':'redis://127.0.0.1:11000','pause_scheduler':1,'maintenance_mode':1}
p=sites/'common_site_config.json'
current=json.loads(p.read_text()) if p.exists() else {}
for k,v in cfg.items():
 if k in current and current[k]!=v: raise RuntimeError('Existing isolated configuration mismatch: '+k)
current.update(cfg);p.write_text(json.dumps(current))
site=sites/'frontend'/'site_config.json'
if site.exists() and tables==0:
 site.parent.rename(sites/('frontend-incomplete-'+str(int(time.time()))))
if not site.exists():
 run(['bench','new-site','frontend','--db-name','restore_verify','--db-host','127.0.0.1','--db-root-username','root','--db-root-password',os.environ['MARIADB_ROOT_PASSWORD'],'--admin-password',os.environ['AIONE_ISOLATED_ADMIN_PASSWORD'],'--no-mariadb-socket'])
else:
 data=json.loads(site.read_text());assert data['db_name']=='restore_verify'
run(['bench','--site','frontend','disable-scheduler'])
run(['bench','--site','frontend','set-maintenance-mode','on'])
print('Empty isolated Frappe site initialized; business apps and fixture acceptance still pending.')
PY
