#!/usr/bin/env bash
set -euo pipefail
test "${1:-}" = --apply
sha=${2:?Reviewed commit required}
[[ "$sha" =~ ^[a-f0-9]{40}$ ]]
project=miwa-aione
region=asia-northeast1
bucket=miwa-aione-acceptance-backups
sa="aione-acceptance-api@$project.iam.gserviceaccount.com"
# This script never creates identities or grants permissions. The dedicated
# bucket and bucket-scoped creator/viewer grant must be separately authorized.
gcloud storage buckets describe "gs://$bucket" --format=json | python3 -c 'import json,sys;d=json.load(sys.stdin);assert d.get("uniform_bucket_level_access") is True;assert d.get("public_access_prevention")=="enforced"'
gcloud run jobs deploy aione-acceptance-postgres-backup --project="$project" --region="$region" \
 --image="$region-docker.pkg.dev/$project/aione/acceptance-postgres-backup:$sha" \
 --service-account="$sa" --set-cloudsql-instances="$project:$region:aione-pg-dev" \
 --set-env-vars="AIONE_ACCEPTANCE_ONLY=true,AIONE_BACKUP_BUCKET=$bucket,INSTANCE_UNIX_SOCKET=/cloudsql/$project:$region:aione-pg-dev" \
 --set-secrets=CANDIDATE_PASSWORD=aione-selection-candidate-password:2 \
 --tasks=1 --parallelism=1 --max-retries=0 --task-timeout=1200s --memory=2Gi --cpu=1 \
 --labels=application=aione,environment=acceptance --quiet
printf 'Candidate backup job deployed; run and verify recovery before adding a schedule.\n'
