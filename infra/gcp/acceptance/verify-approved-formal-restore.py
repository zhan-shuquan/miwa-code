"""Restore approved export in a fresh network-none container; emit aggregates only.

No production credentials, no existing database mount, no application connection.
Stops the container after verification; retained private artifacts support review.
"""
import hashlib
import json
import os
from pathlib import Path
import socket
import subprocess
import time

assert os.getuid()==0 and socket.gethostname()=='aione-acceptance'
os.umask(0o077)
root=Path('/srv/aione-acceptance/formal-restore-review-20261210')
assert root.is_dir() and not root.is_symlink() and (root.stat().st_mode & 0o077)==0
m=json.loads((root/'manifest.json').read_text())
assert m['database']=='aione' and m['sourceReadOnly'] is True
assert hashlib.sha256((root/'formal.dump').read_bytes()).hexdigest()==m['sha256']
assert m['image'].startswith('postgres@sha256:')
container='aione-formal-restore-review-20261210-r2'
assert subprocess.run(['docker','inspect',container],stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL).returncode!=0
data=root/'data-r2'
data.mkdir(mode=0o700,exist_ok=False)
subprocess.run(['docker','pull',m['image']],check=True)
# PostgreSQL 18 creates PGDATA below this mount after dropping privileges.
# Resolve the pinned image's postgres identity; keep the outer export root private.
uid=int(subprocess.check_output(['docker','run','--rm','--network','none','--entrypoint','id',m['image'],'-u','postgres'],text=True))
gid=int(subprocess.check_output(['docker','run','--rm','--network','none','--entrypoint','id',m['image'],'-g','postgres'],text=True))
os.chown(data,uid,gid)
subprocess.run(['docker','run','-d','--name',container,'--network','none',
    '--mount','type=bind,src='+str(data)+',dst=/var/lib/postgresql',
    '-e','POSTGRES_HOST_AUTH_METHOD=trust',m['image']],check=True,stdout=subprocess.DEVNULL)
def run(args, **kwargs):
    return subprocess.run(['docker','exec','-i',container,*args],check=True,**kwargs)
def query(q):
    return run(['psql','-X','-U','postgres','-d','aione_restore_check','-v','ON_ERROR_STOP=1','-At','-c',q],capture_output=True,text=True).stdout.strip()
try:
    for _ in range(60):
        if subprocess.run(['docker','exec',container,'pg_isready','-U','postgres'],stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL).returncode==0: break
        time.sleep(1)
    else: raise RuntimeError('Isolated restore database did not start')
    config=json.loads(subprocess.check_output(['docker','inspect',container],text=True))[0]
    assert config['HostConfig']['NetworkMode']=='none' and not config['HostConfig'].get('PortBindings')
    run(['createdb','-U','postgres','aione_restore_check'])
    with open(root/'formal.dump','rb') as archive:
        run(['pg_restore','--exit-on-error','--no-owner','--no-acl','-U','postgres','-d','aione_restore_check'],stdin=archive,timeout=300)
    counts={}
    for table in m['counts']:
        quoted='"'+table.replace('"','""')+'"'
        counts[table]=int(query('SELECT count(*) FROM public.'+quoted))
    columns=json.loads(query("SELECT json_agg(row_to_json(t)) FROM (SELECT table_name,column_name,data_type,is_nullable FROM information_schema.columns WHERE table_schema='public' ORDER BY table_name,ordinal_position)t"))
    actual_columns=[[r[k] for k in ['table_name','column_name','data_type','is_nullable']] for r in columns]
    constraints=json.loads(query("SELECT json_agg(row_to_json(t)) FROM (SELECT t.relname,c.contype,pg_get_constraintdef(c.oid) AS definition,c.convalidated FROM pg_constraint c JOIN pg_class t ON t.oid=c.conrelid JOIN pg_namespace n ON n.oid=t.relnamespace WHERE n.nspname='public' ORDER BY t.relname,c.contype,pg_get_constraintdef(c.oid))t"))
    actual_constraints=[[r[k] for k in ['relname','contype','definition','convalidated']] for r in constraints]
    assert counts==m['counts'], 'Restored row counts differ'
    assert actual_columns==m['columns'], 'Restored column definitions differ'
    assert actual_constraints==m['constraints'], 'Restored constraints differ'
    broken=int(query('SELECT count(*) FROM discovery_selection_links l LEFT JOIN discovery_records d ON d.id=l.record_id LEFT JOIN product_opportunities p ON p.id=l.selection_id WHERE d.id IS NULL OR p.id IS NULL'))
    assert broken==0, 'Restored discovery linkage invalid'
    result={'status':'FORMAL_ISOLATED_RESTORE_PASS','tables':len(counts),'columns':len(actual_columns),
        'constraints':len(actual_constraints),'bytes':m['bytes'],'sha256':m['sha256'],'brokenDiscoveryLinks':broken,
        'sourceWrites':False,'publicPorts':False,'productionERPTouched':False}
    (root/'VERIFIED.json').write_text(json.dumps(result),encoding='utf8')
    print(json.dumps(result))
finally:
    subprocess.run(['docker','stop',container],check=True,stdout=subprocess.DEVNULL)
