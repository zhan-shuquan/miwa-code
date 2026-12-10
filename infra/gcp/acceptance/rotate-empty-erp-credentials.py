"""Rotate bootstrap credentials only when no candidate business tables exist."""
import os,pathlib,secrets,subprocess,json,socket
assert os.getuid()==0 and socket.gethostname()=='aione-acceptance'
root=pathlib.Path('/srv/aione-acceptance')
assert root.is_mount()
path=root/'secrets/erp.env'
old=dict(line.split('=',1) for line in path.read_text().splitlines())
def sql(statement):
    result=subprocess.run(['docker','exec','-i','aione-selection-candidate-db','mariadb','-uroot','-p'+old['MARIADB_ROOT_PASSWORD'],'-N','-B'],input=statement,text=True,capture_output=True)
    if result.returncode: raise RuntimeError('Isolated credential operation failed; arguments and output omitted')
    return result.stdout.strip()
assert sql("SELECT COUNT(*) FROM information_schema.tables WHERE table_schema='restore_verify'")== '0', 'Only incomplete empty site may use this bootstrap recovery'
hosts=sql("SELECT Host FROM mysql.user WHERE User='root'").splitlines()
assert hosts and all(x in ('localhost','%','127.0.0.1','::1') for x in hosts)
new={k:secrets.token_hex(32) for k in old}
sql(';'.join("ALTER USER 'root'@'"+h+"' IDENTIFIED BY '"+new['MARIADB_ROOT_PASSWORD']+"'" for h in hosts)+';')
temp=path.with_suffix('.new');temp.write_text(''.join(k+'='+v+'\n' for k,v in new.items()));temp.chmod(0o600);temp.replace(path)
# Mask the local failed initialization transcript without exposing its contents.
for user_home in pathlib.Path('/home').iterdir():
    log=user_home/'erp-initialize.log'
    if log.is_file():
        text=log.read_text()
        for value in old.values():text=text.replace(value,'[REDACTED]')
        log.write_text(text)
names=['aione-selection-candidate-erp','aione-acceptance-redis-11000','aione-acceptance-redis-13000','aione-selection-candidate-db']
for name in names:
    result=subprocess.run(['docker','inspect',name],capture_output=True,text=True)
    if result.returncode:continue
    instance=json.loads(result.stdout)[0]
    assert instance['Config']['Labels'].get('environment')=='acceptance'
    assert not instance['HostConfig'].get('PortBindings')
    subprocess.run(['docker','stop',name],check=True,stdout=subprocess.DEVNULL)
    subprocess.run(['docker','rm',name],check=True,stdout=subprocess.DEVNULL)
print('Empty isolated bootstrap credentials rotated; persistent volumes preserved. Re-run the reviewed initializer.')
