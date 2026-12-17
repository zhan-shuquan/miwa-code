#!/usr/bin/env bash
set -euo pipefail
test "${1:-}" = --apply
branch=$(git branch --show-current)
case "$branch" in
 fix/discovery-realtime-claim) origin=https://miwa-aione-test-git-fix-discover-80e115-info-64613987s-projects.vercel.app ;;
 fix/discovery-sse-origin) origin=https://miwa-aione-test-git-fix-discover-7c6463-info-64613987s-projects.vercel.app ;;
 *) exit 1 ;;
esac
test -z "$(git status --porcelain --untracked-files=no)"
# Input contains only SHA256 hashes of <=8h synthetic sessions, never cookies.
sessions_file="${2:?Synthetic session hash JSON file required}"
project=miwa-aione
region=asia-northeast1
service=aione-acceptance-api
sha=$(git rev-parse HEAD)
short=$(git rev-parse --short=12 HEAD)
out="${HOME}/.cache/aione-realtime-review/$sha"
mkdir -p "$out"
gcloud run services describe "$service" --project="$project" --region="$region" --format=json > "$out/before.json"
python3 - "$out/before.json" "$sessions_file" <<'PY'
import json,sys,datetime,re
d=json.load(open(sys.argv[1]));s=d['spec']['template']['spec'];e={x['name']:x for x in s['containers'][0].get('env',[])}
assert s['serviceAccountName']=='aione-acceptance-api@miwa-aione.iam.gserviceaccount.com'
assert e['AIONE_ACCEPTANCE_ONLY']['value']=='true'
assert e['AIONE_SELECTION_CANDIDATE_ENABLED']['value']=='true'
assert e['CANDIDATE_PASSWORD']['valueFrom']['secretKeyRef']['name']=='aione-selection-candidate-password'
assert not any(k in e for k in ['DATABASE_URL','DB_PASS','DB_PASSWORD','PGPASSWORD','DB_NAME','DB_USER','AIONE_CONNECTOR_TOKEN'])
rows=json.load(open(sys.argv[2]));assert sorted(r['personId'] for r in rows)==['86000','86001','86009']
now=datetime.datetime.now(datetime.timezone.utc)
for r in rows:
 assert re.fullmatch('[a-f0-9]{64}',r['hash'])
 expires=datetime.datetime.fromisoformat(r['expiresAt'].replace('Z','+00:00'));assert now<expires<=now+datetime.timedelta(hours=8)
print('PASS existing candidate identity and synthetic session boundary')
PY
image="$region-docker.pkg.dev/$project/aione/aione-backend:realtime-review-$sha"
gcloud builds submit --project="$project" --tag="$image" .
sessions=$(python3 -c 'import json,sys;print(json.dumps(json.load(open(sys.argv[1])),separators=(",",":")))' "$sessions_file")
# Existing service only; preserve IAM, secrets, scaling, concurrency and default traffic.
gcloud run deploy "$service" --project="$project" --region="$region" --image="$image" \
 --no-traffic --tag=realtime262 --revision-suffix="rt262-$short" \
 --update-env-vars="^|^AIONE_REALTIME_ACCEPTANCE_ENABLED=true|AIONE_REALTIME_ACCEPTANCE_ORIGIN=$origin|AIONE_REALTIME_ACCEPTANCE_SESSIONS=$sessions|AIONE_EMBEDDED_ERP_COST=false" --quiet
gcloud run services describe "$service" --project="$project" --region="$region" --format=json > "$out/after.json"
python3 - "$out/before.json" "$out/after.json" <<'PY'
import json,sys
a,b=[json.load(open(p)) for p in sys.argv[1:]]
traffic=lambda d:sorted((r['revisionName'],r.get('percent',0)) for r in d['status']['traffic'] if r.get('percent',0))
assert traffic(a)==traffic(b),'Existing candidate traffic changed; stop for review'
x,y=[d['spec']['template'] for d in [a,b]]
for k in ['serviceAccountName','containerConcurrency','timeoutSeconds']:assert x['spec'].get(k)==y['spec'].get(k),k
assert x['spec']['containers'][0]['resources']==y['spec']['containers'][0]['resources']
for k in ['autoscaling.knative.dev/minScale','autoscaling.knative.dev/maxScale','run.googleapis.com/cloudsql-instances']:assert x['metadata']['annotations'].get(k)==y['metadata']['annotations'].get(k),k
print('PASS unchanged candidate default traffic, service account, resources, scaling and database transport')
print('revision:',b['status']['latestReadyRevisionName'])
print('review tag:',next(r['url'] for r in b['status']['traffic'] if r.get('tag')=='realtime262'))
PY
