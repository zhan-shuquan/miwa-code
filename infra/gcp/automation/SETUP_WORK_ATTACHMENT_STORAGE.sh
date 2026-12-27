#!/usr/bin/env bash
# Explicit operator action only. Never invoked by a build or application startup.
set -euo pipefail
source infra/gcp/cloud-shell/CURRENT_BASELINE.sh
assert_aione_current_baseline
BUCKET=miwa-aione-work-attachments
RUNTIME_SA="${AIONE_RUNTIME_SERVICE_ACCOUNT_NAME}@${AIONE_PROJECT_ID}.iam.gserviceaccount.com"
if [[ "${1:-}" != '--apply-private-storage' ]]; then
  printf 'Plan only: private gs://%s, uniform access, public access prevention, 7-day soft delete; runtime create/read only.\n' "$BUCKET"
  exit 0
fi
if ! gcloud storage buckets describe "gs://$BUCKET" --project="$AIONE_PROJECT_ID" >/dev/null 2>&1; then
  gcloud storage buckets create "gs://$BUCKET" --project="$AIONE_PROJECT_ID" --location="$AIONE_REGION" --uniform-bucket-level-access --public-access-prevention
fi
gcloud storage buckets update "gs://$BUCKET" --project="$AIONE_PROJECT_ID" --uniform-bucket-level-access --public-access-prevention --soft-delete-duration=7d
for role in roles/storage.objectCreator roles/storage.objectViewer; do
  gcloud storage buckets add-iam-policy-binding "gs://$BUCKET" --member="serviceAccount:$RUNTIME_SA" --role="$role" --project="$AIONE_PROJECT_ID"
done
gcloud storage buckets describe "gs://$BUCKET" --project="$AIONE_PROJECT_ID" --format='json(name,location,iamConfiguration,softDeletePolicy)'
gcloud storage buckets get-iam-policy "gs://$BUCKET" --project="$AIONE_PROJECT_ID"
