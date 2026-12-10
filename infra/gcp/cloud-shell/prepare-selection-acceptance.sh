#!/usr/bin/env bash
set -euo pipefail
# Explicit candidate deployment. No main merge, ERP requests or production migration.
project=miwa-aione
region=asia-northeast1
service=aione-backend-current
sha=$(git rev-parse HEAD)
image="$region-docker.pkg.dev/$project/aione/aione-backend:selection-$sha"
socket="/cloudsql/$project:$region:aione-pg-dev"
runtime="aione-runtime@$project.iam.gserviceaccount.com"
secret=aione-selection-candidate-password
before=$(gcloud run services describe "$service" --region="$region" --project="$project" --format=json | python3 -c 'import sys,json; print(json.dumps([x for x in json.load(sys.stdin)["status"]["traffic"] if x.get("percent",0)>0],sort_keys=True))')
gcloud builds submit --project="$project" --tag="$image" .
if ! gcloud secrets describe "$secret" --project="$project" >/dev/null 2>&1; then
  secret_file=$(mktemp)
  chmod 600 "$secret_file"
  python3 -c 'import secrets,sys; open(sys.argv[1],"w").write(secrets.token_hex(32))' "$secret_file"
  gcloud secrets create "$secret" --project="$project" --replication-policy=automatic --data-file="$secret_file"
  rm -f "$secret_file"
fi
# Uses existing runtime secret access; never grants new IAM permissions.
job="aione-selection-acceptance-prepare"
cleanup_admin_binding() {
  gcloud run jobs update "$job" --project="$project" --region="$region" --remove-secrets=CANDIDATE_BOOTSTRAP_ADMIN_PASSWORD --quiet
}
gcloud run jobs deploy "$job" --project="$project" --region="$region" --image="$image" --service-account="$runtime" --set-cloudsql-instances="$project:$region:aione-pg-dev" --set-env-vars="INSTANCE_UNIX_SOCKET=$socket" --set-secrets="CANDIDATE_PASSWORD=$secret:latest,DB_PASS=aione-db-password-dev:latest,CANDIDATE_BOOTSTRAP_ADMIN_PASSWORD=aione-postgres-admin-password:latest" --command=node --args=scripts/prepare-selection-candidate.mjs --tasks=1 --max-retries=0 --task-timeout=5m --quiet
trap cleanup_admin_binding EXIT
gcloud run jobs execute "$job" --project="$project" --region="$region" --wait
# Remove the one-shot job's administrative secret binding after bootstrap.
cleanup_admin_binding
trap - EXIT
gcloud run deploy "$service" --project="$project" --region="$region" --image="$image" --no-traffic --tag=selection-acceptance --update-env-vars="AIONE_SELECTION_CANDIDATE_ENABLED=true,AIONE_SELECTION_CANDIDATE_COST_URL=http://127.0.0.1:8755" --update-secrets="CANDIDATE_PASSWORD=$secret:latest" --quiet
after=$(gcloud run services describe "$service" --region="$region" --project="$project" --format=json | python3 -c 'import sys,json; print(json.dumps([x for x in json.load(sys.stdin)["status"]["traffic"] if x.get("percent",0)>0],sort_keys=True))')
test "$before" = "$after"
gcloud run services describe "$service" --project="$project" --region="$region" --format='yaml(status.traffic)'
printf 'SELECTION CANDIDATE READY; production traffic unchanged; commit %s\n' "$sha"
