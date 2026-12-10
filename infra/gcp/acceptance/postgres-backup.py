"""Candidate-only snapshot, private backup readback and disposable restore.

No production connection fallback, no source writes, no in-place restore.
Requires objectCreator + objectViewer on the dedicated backup bucket only.
"""
import datetime
import hashlib
import json
import os
import pathlib
import subprocess
import tempfile
import urllib.parse
import urllib.request
import uuid

DATABASE = "aione_selection_candidate"
SOCKET = "/cloudsql/miwa-aione:asia-northeast1:aione-pg-dev"
BUCKET = "miwa-aione-acceptance-backups"


def config(env):
    if env.get("AIONE_ACCEPTANCE_ONLY") != "true":
        raise ValueError("Acceptance opt-in required")
    if any(env.get(k) for k in ["DATABASE_URL", "DB_NAME", "DB_USER", "DB_PASS", "PGPASSWORD", "PGHOST"]):
        raise ValueError("Ambiguous database configuration rejected")
    if env.get("INSTANCE_UNIX_SOCKET") != SOCKET or env.get("AIONE_BACKUP_BUCKET") != BUCKET:
        raise ValueError("Dedicated candidate targets required")
    if not env.get("CANDIDATE_PASSWORD"):
        raise ValueError("Candidate credential required")
    return {"host": SOCKET, "dbname": DATABASE, "user": DATABASE,
            "password": env["CANDIDATE_PASSWORD"], "connect_timeout": 15}


def request(url, data=None, token=None):
    headers = {"Authorization": "Bearer " + token} if token else {"Metadata-Flavor": "Google"}
    if data is not None:
        headers["Content-Type"] = "application/octet-stream"
    with urllib.request.urlopen(urllib.request.Request(url, data=data, headers=headers), timeout=180) as response:
        return response.read()


def put_get(name, data, token):
    query = urllib.parse.urlencode({"uploadType": "media", "name": name, "ifGenerationMatch": "0"})
    info = json.loads(request(f"https://storage.googleapis.com/upload/storage/v1/b/{BUCKET}/o?{query}", data, token))
    url = (f"https://storage.googleapis.com/storage/v1/b/{BUCKET}/o/"
           + urllib.parse.quote(name, safe="") + "?alt=media&generation=" + info["generation"])
    actual = request(url, token=token)
    if hashlib.sha256(actual).digest() != hashlib.sha256(data).digest():
        raise RuntimeError("Stored backup hash mismatch")
    return actual


def counts(connection):
    from psycopg2 import sql
    with connection.cursor() as cursor:
        cursor.execute("SELECT schemaname,tablename FROM pg_tables WHERE schemaname='public' ORDER BY tablename")
        tables = cursor.fetchall()
        result = {}
        for schema, table in tables:
            cursor.execute(sql.SQL("SELECT COUNT(*) FROM {}.{}").format(sql.Identifier(schema), sql.Identifier(table)))
            result[schema + "." + table] = cursor.fetchone()[0]
        return result


def main():
    import psycopg2
    os.umask(0o077)
    cfg = config(os.environ)
    # Source and pg_dump share one read-only repeatable-read snapshot.
    with tempfile.TemporaryDirectory(prefix="aione-candidate-backup-") as temp:
        root = pathlib.Path(temp)
        dump = root / "candidate.dump"
        with psycopg2.connect(**cfg) as source:
            source.set_session(isolation_level="REPEATABLE READ", readonly=True)
            with source.cursor() as cursor:
                cursor.execute("SELECT current_database(),current_user,current_setting('server_version_num')::int")
                db, role, version = cursor.fetchone()
                if (db, role) != (DATABASE, DATABASE) or not 180000 <= version < 190000:
                    raise RuntimeError("Source identity/version mismatch")
                cursor.execute("SELECT pg_export_snapshot()")
                snapshot = cursor.fetchone()[0]
            expected = counts(source)
            env = {**os.environ, "PGPASSWORD": cfg["password"]}
            subprocess.run(["pg_dump", "--host", SOCKET, "--username", DATABASE, "--dbname", DATABASE,
                            "--format=custom", "--no-owner", "--no-acl", "--snapshot", snapshot,
                            "--file", str(dump)], env=env, check=True, timeout=300)
        data = dump.read_bytes()
        if not data or len(data) > 256 * 1024 * 1024:
            raise RuntimeError("Backup outside reviewed size limit")
        token = json.loads(request("http://metadata.google.internal/computeMetadata/v1/instance/service-accounts/default/token"))["access_token"]
        stamp = datetime.datetime.now(datetime.timezone.utc).strftime("%Y%m%dT%H%M%SZ")
        prefix = f"postgres/{stamp}-{uuid.uuid4()}"
        dump.write_bytes(put_get(prefix + "/candidate.dump", data, token))
        # Restore only into a fresh local cluster with no TCP listener.
        cluster, socket = root / "restore", root / "socket"
        socket.mkdir()
        subprocess.run(["initdb", "-D", str(cluster), "--auth-local=trust", "--auth-host=reject"], check=True, stdout=subprocess.DEVNULL)
        subprocess.run(["pg_ctl", "-D", str(cluster), "-l", str(root / "restore.log"), "-o",
                        f"-k {socket} -c listen_addresses=''", "-w", "start"], check=True, stdout=subprocess.DEVNULL)
        try:
            subprocess.run(["createdb", "-h", str(socket), "aione_restore_check"], check=True)
            subprocess.run(["pg_restore", "--exit-on-error", "--no-owner", "--no-acl", "-h", str(socket),
                            "-d", "aione_restore_check", str(dump)], check=True, timeout=300)
            with psycopg2.connect(host=str(socket), dbname="aione_restore_check", user="postgres") as restored:
                actual = counts(restored)
            if actual != expected:
                raise RuntimeError("Restored table counts differ from source snapshot")
            manifest = {"database": DATABASE, "snapshotAt": stamp, "sha256": hashlib.sha256(data).hexdigest(),
                        "bytes": len(data), "tableCount": len(expected), "rowCounts": expected,
                        "storageReadbackVerified": True, "disposableRestoreVerified": True}
            put_get(prefix + "/COMPLETE.json", json.dumps(manifest).encode(), token)
            print(json.dumps({"status": "verified", "database": DATABASE, "backup": prefix,
                              "tableCount": len(expected), "bytes": len(data)}))
        finally:
            subprocess.run(["pg_ctl", "-D", str(cluster), "-m", "fast", "-w", "stop"], check=True, stdout=subprocess.DEVNULL)


if __name__ == "__main__":
    main()
