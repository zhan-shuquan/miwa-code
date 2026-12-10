#!/usr/bin/env bash
set -euo pipefail
test "${1:-}" = --apply
project=miwa-aione
region=asia-northeast1
service=aione-acceptance-api
sa="aione-acceptance-api@$project.iam.gserviceaccount.com"
sha=$(git rev-parse HEAD)
image="$region-docker.pkg.dev/$project/aione/aione-backend:acceptance-$sha"
test -f apps/systems/aione/backend/acceptance-server.js
gcloud iam service-accounts describe "$sa" --project="$project" >/dev/null 2>&1 || \
 gcloud iam service-accounts create aione-acceptance-api --project="$project" --display-name='AIONE isolated acceptance API'
# Cloud SQL connection transport only. Database credentials are the restricted
# acceptance role, already verified to have no production table privileges.
gcloud projects add-iam-policy-binding "$project" --member="serviceAccount:$sa" --role=roles/cloudsql.client --condition=None --quiet >/dev/null
for secret in aione-selection-candidate-password aione-selection-candidate-connector-token; do
 gcloud secrets add-iam-policy-binding "$secret" --project="$project" --member="serviceAccount:$sa" --role=roles/secretmanager.secretAccessor --quiet >/dev/null
done
# Read only the existing reviewed rule hashes. Do not inherit its env or secrets.
read -r rule identification < <(gcloud run services describe aione-backend-current --project="$project" --region="$region" --format=json | python3 -c 'import json,sys,re;d=json.load(sys.stdin);e={x["name"]:x.get("value","") for x in d["spec"]["template"]["spec"]["containers"][0].get("env",[])};v=[e.get(k,"") for k in ["ERP_REVIEWED_RULE_SHA256","ERP_REVIEWED_IDENTIFICATION_SHA256"]];assert all(re.fullmatch("[a-f0-9]{64}",x) for x in v);print(*v)')
gcloud builds submit --project="$project" --tag="$image" .
gcloud run deploy "$service" --project="$project" --region="$region" --image="$image" \
 --service-account="$sa" --no-allow-unauthenticated --ingress=all \
 --set-cloudsql-instances="$project:$region:aione-pg-dev" --memory=1Gi --cpu=1 --max-instances=2 --min-instances=0 \
 --set-env-vars="AIONE_ACCEPTANCE_ONLY=true,AIONE_SELECTION_CANDIDATE_ENABLED=true,AIONE_SELECTION_WORKSPACE_ENABLED=true,AIONE_EMBEDDED_ERP_COST=true,ERP_COST_URL=http://127.0.0.1:8755,AIONE_SELECTION_CANDIDATE_COST_URL=http://127.0.0.1:8755,INSTANCE_UNIX_SOCKET=/cloudsql/$project:$region:aione-pg-dev,ERP_REVIEWED_RULE_SHA256=$rule,ERP_REVIEWED_IDENTIFICATION_SHA256=$identification" \
 --set-secrets=CANDIDATE_PASSWORD=aione-selection-candidate-password:2,AIONE_SELECTION_CANDIDATE_CONNECTOR_TOKEN=aione-selection-candidate-connector-token:1 \
 --labels=application=aione,environment=acceptance --quiet
gcloud run services add-iam-policy-binding "$service" --project="$project" --region="$region" \
 --member="serviceAccount:aione-vercel-invoker@$project.iam.gserviceaccount.com" --role=roles/run.invoker --quiet >/dev/null
gcloud run services describe "$service" --project="$project" --region="$region" --format='yaml(status.url,status.latestReadyRevisionName,spec.template.spec.serviceAccountName)'
printf 'Candidate API deployed. Verify before changing the candidate frontend upstream. No production traffic changed.\n'
