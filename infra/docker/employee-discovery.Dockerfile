# Deterministic incremental release atop the verified employee-mobile image.
FROM asia-northeast1-docker.pkg.dev/miwa-aione/aione/aione-backend@sha256:b09dbccf6e3b9a350ba121bfc9c1158df7fed4c4c3dc6c6d63c47df353156a97
COPY apps/systems/aione/backend/src/http/employee-device-gateway.js ./src/http/employee-device-gateway.js
COPY apps/systems/aione/backend/src/services/discovery-submissions.js ./src/services/discovery-submissions.js
RUN node --input-type=module -e "await import('./server.js'); console.log('discovery view import PASS'); process.exit(0)"
