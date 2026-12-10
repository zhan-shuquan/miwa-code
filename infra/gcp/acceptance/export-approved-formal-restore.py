"""One-time operator-approved AIONE export. No ERP access or source writes.

Run in authenticated Cloud Shell only. Never install on the candidate worker.
Private dump and aggregate manifest stay outside the repository.
"""
import hashlib
import json
import os
from pathlib import Path
import subprocess
import time
import psycopg2
from psycopg2 import sql

os.umask(0o077)
root = Path('/tmp/aione-formal-restore-20261210')
root.mkdir(mode=0o700, exist_ok=False)
image = 'postgres:18-bookworm'
subprocess.run(['docker', 'pull', image], check=True)
image = json.loads(subprocess.check_output(['docker', 'image', 'inspect', image], text=True))[0]['RepoDigests'][0]
proxy = subprocess.Popen(['cloud-sql-proxy', '--address', '127.0.0.1', '--port', '15439',
    'miwa-aione:asia-northeast1:aione-pg-dev'], stdout=open(root/'proxy.log','w'), stderr=subprocess.STDOUT)
try:
    time.sleep(3)
    password = subprocess.check_output(['gcloud','--account=info@miwa-happyhouse.com','secrets','versions','access',
        'latest','--secret=aione-db-password-dev','--project=miwa-aione'], text=True).strip()
    with psycopg2.connect(host='127.0.0.1',port=15439,dbname='aione',user='aione_app',password=password,connect_timeout=15) as db:
        db.set_session(isolation_level='REPEATABLE READ', readonly=True)
        with db.cursor() as c:
            c.execute("SET LOCAL statement_timeout='120s'")
            c.execute("SELECT current_database(),current_user,current_setting('server_version_num')::int,current_setting('transaction_read_only')")
            name, role, version, readonly = c.fetchone()
            assert (name, role, readonly)==('aione','aione_app','on') and 180000<=version<190000
            c.execute('SELECT pg_database_size(current_database())')
            assert c.fetchone()[0] < 512*1024*1024, 'Source exceeds reviewed recovery capacity'
            c.execute('SELECT pg_export_snapshot()')
            snapshot = c.fetchone()[0]
            c.execute("SELECT tablename FROM pg_tables WHERE schemaname='public' ORDER BY tablename")
            tables=[r[0] for r in c.fetchall()]
            counts={}
            for table in tables:
                c.execute(sql.SQL('SELECT COUNT(*) FROM public.{}').format(sql.Identifier(table)))
                counts[table]=c.fetchone()[0]
            c.execute("SELECT table_name,column_name,data_type,is_nullable FROM information_schema.columns WHERE table_schema='public' ORDER BY table_name,ordinal_position")
            columns=c.fetchall()
            c.execute("SELECT t.relname,c.contype,pg_get_constraintdef(c.oid),c.convalidated FROM pg_constraint c JOIN pg_class t ON t.oid=c.conrelid JOIN pg_namespace n ON n.oid=t.relnamespace WHERE n.nspname='public' ORDER BY t.relname,c.contype,pg_get_constraintdef(c.oid)")
            constraints=c.fetchall()
            with open(root/'formal.dump','wb') as output:
                subprocess.run(['docker','run','--rm','--network','host','-e','PGPASSWORD','-e','PGOPTIONS',image,
                    'pg_dump','-h','127.0.0.1','-p','15439','-U','aione_app','-d','aione','--format=custom',
                    '--no-owner','--no-acl','--snapshot',snapshot],
                    env={**os.environ,'PGPASSWORD':password,'PGOPTIONS':'-c default_transaction_read_only=on'},
                    stdout=output,check=True,timeout=300)
    del password
    data=(root/'formal.dump').read_bytes()
    assert 0<len(data)<256*1024*1024
    manifest={'database':'aione','sourceReadOnly':True,'image':image,'bytes':len(data),
        'sha256':hashlib.sha256(data).hexdigest(),'counts':counts,'columns':columns,'constraints':constraints}
    (root/'manifest.json').write_text(json.dumps(manifest),encoding='utf8')
    print(json.dumps({'status':'EXPORTED_READ_ONLY','tableCount':len(counts),'bytes':len(data),'sha256':manifest['sha256'],'image':image}))
finally:
    proxy.terminate()
    proxy.wait()
