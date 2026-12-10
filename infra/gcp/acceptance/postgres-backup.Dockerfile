FROM postgres:18-bookworm
RUN apt-get update && apt-get install -y --no-install-recommends python3 python3-psycopg2 ca-certificates && rm -rf /var/lib/apt/lists/*
COPY infra/gcp/acceptance/postgres-backup.py /opt/aione/postgres-backup.py
COPY infra/gcp/acceptance/test-postgres-backup.py /opt/aione/test-postgres-backup.py
RUN python3 /opt/aione/test-postgres-backup.py
USER postgres
ENTRYPOINT ["python3", "/opt/aione/postgres-backup.py"]
