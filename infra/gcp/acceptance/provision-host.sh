#!/usr/bin/env bash
set -euo pipefail
# Dedicated acceptance infrastructure only. Never changes production resources.
project=${GOOGLE_CLOUD_PROJECT:?Set the reviewed project explicitly}
region=${AIONE_ACCEPTANCE_REGION:-asia-northeast1}
zone=${AIONE_ACCEPTANCE_ZONE:-asia-northeast1-b}
name=aione-acceptance
sa="aione-acceptance-worker@$project.iam.gserviceaccount.com"
labels=application=aione,environment=acceptance,managed_by=aione-repo
test "${1:-}" = --apply || { echo 'Review this script and run with --apply after resource authorization.'; exit 2; }
test "$project" = miwa-aione
test "$region" = asia-northeast1
[[ "$zone" = "$region-"[abc] ]]
root=$(cd "$(dirname "$0")" && pwd)
gcloud config get-value account >/dev/null
gcloud iam service-accounts describe "$sa" --project="$project" >/dev/null 2>&1 || \
 gcloud iam service-accounts create aione-acceptance-worker --project="$project" --display-name='AIONE isolated acceptance worker'
# No project editor, production secret, SQL client or production ERP grants.
for role in roles/logging.logWriter roles/monitoring.metricWriter; do
 gcloud projects add-iam-policy-binding "$project" --member="serviceAccount:$sa" --role="$role" --condition=None --quiet >/dev/null
done
gcloud secrets add-iam-policy-binding aione-selection-candidate-connector-token --project="$project" --member="serviceAccount:$sa" --role=roles/secretmanager.secretAccessor --quiet >/dev/null
gcloud compute networks describe "$name" --project="$project" >/dev/null 2>&1 || \
 gcloud compute networks create "$name" --project="$project" --subnet-mode=custom --bgp-routing-mode=regional
gcloud compute networks subnets describe "$name" --project="$project" --region="$region" >/dev/null 2>&1 || \
 gcloud compute networks subnets create "$name" --project="$project" --region="$region" --network="$name" --range=10.80.0.0/24 --enable-private-ip-google-access
gcloud compute firewall-rules describe aione-acceptance-iap-ssh --project="$project" >/dev/null 2>&1 || \
 gcloud compute firewall-rules create aione-acceptance-iap-ssh --project="$project" --network="$name" --direction=INGRESS --action=ALLOW --rules=tcp:22 --source-ranges=35.235.240.0/20 --target-service-accounts="$sa"
gcloud compute resource-policies describe aione-acceptance-daily --project="$project" --region="$region" >/dev/null 2>&1 || \
 gcloud compute resource-policies create snapshot-schedule aione-acceptance-daily --project="$project" --region="$region" --daily-schedule --start-time=18:00 --max-retention-days=7 --on-source-disk-delete=keep-auto-snapshots --storage-location="$region"
gcloud compute disks describe aione-acceptance-data --project="$project" --zone="$zone" >/dev/null 2>&1 || \
 gcloud compute disks create aione-acceptance-data --project="$project" --zone="$zone" --size=60GB --type=pd-balanced --labels="$labels" --resource-policies=aione-acceptance-daily
if gcloud compute instances describe "$name" --project="$project" --zone="$zone" >/dev/null 2>&1; then
 echo 'Instance already exists. No replacement or configuration overwrite performed.'
else
 gcloud compute instances create "$name" --project="$project" --zone="$zone" --machine-type=e2-standard-2 \
  --image-family=debian-12 --image-project=debian-cloud --boot-disk-size=20GB --boot-disk-type=pd-balanced \
  --disk=name=aione-acceptance-data,device-name=aione-acceptance-data,mode=rw,boot=no,auto-delete=no \
  --network="$name" --subnet="$name" --service-account="$sa" --scopes=cloud-platform \
  --metadata=enable-oslogin=TRUE,block-project-ssh-keys=TRUE \
  --metadata-from-file=startup-script="$root/startup-host.sh" --labels="$labels" \
  --shielded-secure-boot --shielded-vtpm --shielded-integrity-monitoring --deletion-protection \
  --maintenance-policy=MIGRATE --restart-on-failure
fi
gcloud compute instances describe "$name" --project="$project" --zone="$zone" \
 --format='yaml(name,status,machineType,labels,serviceAccounts.email,disks.deviceName,disks.autoDelete,networkInterfaces.network)'
