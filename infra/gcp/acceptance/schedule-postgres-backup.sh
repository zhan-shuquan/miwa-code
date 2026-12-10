#!/usr/bin/env bash
set -euo pipefail
test "${1:-}" = --apply
project=miwa-aione
region=asia-northeast1
job=aione-acceptance-postgres-backup
sa="aione-acceptance-api@$project.iam.gserviceaccount.com"
# No IAM changes here. Grant run.invoker on this job only after explicit approval.
# Deploy only after a completed backup/restore execution has been verified.
uri="https://run.googleapis.com/v2/projects/$project/locations/$region/jobs/$job:run"
action=create
if gcloud scheduler jobs describe "$job" --project="$project" --location="$region" >/dev/null 2>&1; then
  action=update
fi
gcloud scheduler jobs "$action" http "$job" --project="$project" --location="$region" \
  --schedule='0 3 * * *' --time-zone=Asia/Tokyo --uri="$uri" --http-method=POST \
  --oauth-service-account-email="$sa" --oauth-token-scope=https://www.googleapis.com/auth/cloud-platform \
  --message-body='{}' --attempt-deadline=60s --max-retry-attempts=0 --quiet
