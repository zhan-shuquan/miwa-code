"""Isolated acceptance only; cannot create a production cutover manifest."""
import json
import re
from datetime import datetime, timezone
from pathlib import Path

SERVICE = 'aione-work-candidate'
INSTANCE = 'aione-work-candidate'
DB = 'aione_work_candidate'
SA = 'aione-work-candidate@miwa-aione.iam.gserviceaccount.com'
BUCKET = 'miwa-aione-work-candidate-attachments'
API = 'https://aione-work-candidate-jjlnxogxta-an.a.run.app'
NETWORK = 'aione-work-candidate-vpc'
SUBNET = 'aione-work-candidate-subnet'
PRIVATE_NETWORK_ARGS = ('--network='+NETWORK, '--subnet='+SUBNET, '--vpc-egress=private-ranges-only')
JOB_LIMITS = ('--cpu=1', '--memory=512Mi', '--parallelism=1')
SERVICE_LIMITS = ('--cpu=1', '--memory=512Mi', '--min=0', '--max=1', '--min-instances=0',
                  '--max-instances=1', '--concurrency=4', '--timeout=60', '--cpu-throttling', '--no-cpu-boost')


def prepare(r, sha, image, output, config):
    # Only the non-secret, deployment-specific origin/expiry are operator inputs.
    if set(config) != {'origin', 'expires', 'googleClientId'} or not re.fullmatch(r'https://[a-z0-9-]+\.vercel\.app', config['origin']):
        raise ValueError('Exact protected Vercel deployment origin required')
    if not isinstance(config['googleClientId'], str) or not re.fullmatch(r'[0-9]+-[a-z0-9]+\.apps\.googleusercontent\.com', config['googleClientId']):
        raise ValueError('Explicit Google OAuth client ID required')
    end = datetime.fromisoformat(config['expires'].replace('Z', '+00:00'))
    remaining = (end-datetime.now(timezone.utc)).total_seconds()
    if not 0 < remaining <= 86400:
        raise ValueError('Candidate access expiry must be within 24 hours')
    if not re.fullmatch('[a-f0-9]{40}', sha) or not re.fullmatch(re.escape(r.IMAGE)+'[a-f0-9]{64}', image):
        raise ValueError('Exact SHA and immutable digest required')
    before = r.traffic(r.service())
    if sum(before.values()) != 100:
        raise ValueError('Unexpected production traffic')
    # Resources and synthetic schema/identities must be separately approved/provisioned.
    instance = json.loads(r.gcloud('sql', 'instances', 'describe', INSTANCE, '--format=json'))
    if instance.get('connectionName') != 'miwa-aione:asia-northeast1:'+INSTANCE or instance.get('state') != 'RUNNABLE':
        raise ValueError('Isolated SQL instance unavailable')
    ip_config=instance.get('settings',{}).get('ipConfiguration',{})
    if ip_config.get('ipv4Enabled') is not False or not ip_config.get('privateNetwork','').endswith('/networks/'+NETWORK):
        raise ValueError('Candidate SQL must use its private-only network')
    subnet=json.loads(r.gcloud('compute','networks','subnets','describe',SUBNET,'--region='+r.REGION,'--format=json'))
    if not subnet.get('network','').endswith('/networks/'+NETWORK) or subnet.get('privateIpGoogleAccess') is not True:
        raise ValueError('Candidate subnet/private Google access mismatch')
    existing = json.loads(r.gcloud('run','services','describe',SERVICE,'--region='+r.REGION,'--format=json'))
    if existing.get('status',{}).get('url') != API:
        raise ValueError('Pre-provisioned private candidate service URL mismatch')
    policy=json.loads(r.gcloud('run','services','get-iam-policy',SERVICE,'--region='+r.REGION,'--format=json'))
    if any(member in ('allUsers','allAuthenticatedUsers') for b in policy.get('bindings',[]) for member in b.get('members',[])):
        raise ValueError('Candidate service must require IAM')
    connection='miwa-aione:asia-northeast1:'+INSTANCE
    env=('NODE_ENV=production,AIONE_WORK_CANDIDATE=true,DB_USER='+DB+',DB_NAME='+DB+
         ',AIONE_CANDIDATE_SQL_CONNECTION='+connection+',AIONE_EMPLOYEE_AUTH_ENABLED=true'+
         ',AIONE_GOOGLE_CLIENT_ID='+config['googleClientId']+
         ',AIONE_ALLOW_PREVIEW_ACTOR=false,AIONE_ALLOW_SYSTEM_WRITES=false,AIONE_WORK_ATTACHMENT_BUCKET='+BUCKET+
         ',AIONE_RELEASE_COMMIT='+sha+',AIONE_CANDIDATE_ACCESS_EXPIRES='+config['expires']+
         ',AIONE_AUTH_ORIGINS='+config['origin']+',AIONE_CORS_ORIGINS='+config['origin'])
    secrets='DB_PASS=aione-work-candidate-db-password:latest,AIONE_CANDIDATE_ACCESS_TOKEN=aione-work-candidate-access:latest'
    # Separate job name and identity; never mutate the CURRENT preflight job.
    r.gcloud('run','jobs','deploy','aione-work-candidate-preflight','--region='+r.REGION,'--image='+image,
             *PRIVATE_NETWORK_ARGS,*JOB_LIMITS,
             '--service-account='+SA,'--clear-cloudsql-instances','--set-env-vars='+env,
             '--set-secrets='+secrets,'--command=npm','--args=run,db:preflight,--,--strict','--tasks=1','--max-retries=0','--task-timeout=10m','--quiet')
    r.gcloud('run','jobs','execute','aione-work-candidate-preflight','--region='+r.REGION,'--wait')
    r.gcloud('run','jobs','deploy','aione-work-candidate-storage-probe','--region='+r.REGION,'--image='+image,
             *PRIVATE_NETWORK_ARGS,*JOB_LIMITS,
             '--service-account='+SA,'--set-env-vars=AIONE_RELEASE_COMMIT='+sha+',AIONE_WORK_ATTACHMENT_BUCKET='+BUCKET+',AIONE_WORK_CANDIDATE=true',
             '--command=node','--args=scripts/probe-work-attachment-storage.mjs','--tasks=1','--max-retries=0','--task-timeout=120s','--quiet')
    r.gcloud('run','jobs','execute','aione-work-candidate-storage-probe','--region='+r.REGION,'--wait')
    manifest=dict(kind='isolated-acceptance-only',sha=sha,image=image,service=SERVICE,project=r.PROJECT,
                  database=DB,instance=INSTANCE,runtimeIdentity=SA,bucket=BUCKET,network=NETWORK,subnet=SUBNET,
                  origin=config['origin'],expires=config['expires'],googleClientId=config['googleClientId'],previousProductionTraffic=before)
    for key,enabled in [('fallback',False),('candidate',True)]:
        tag=('candidate-' if enabled else 'safe-')+sha[:12]
        r.gcloud('run','deploy',SERVICE,'--region='+r.REGION,'--image='+image,'--service-account='+SA,
                 *PRIVATE_NETWORK_ARGS,*SERVICE_LIMITS,
                 '--no-allow-unauthenticated','--no-traffic','--tag='+tag,'--clear-cloudsql-instances',
                 '--set-env-vars='+env+',AIONE_WORK_HOME_V11_ENABLED='+str(enabled).lower(),'--set-secrets='+secrets,'--quiet')
        state=json.loads(r.gcloud('run','services','describe',SERVICE,'--region='+r.REGION,'--format=json'))
        revision=next(t['revisionName'] for t in state['status']['traffic'] if t.get('tag')==tag)
        rev=json.loads(r.gcloud('run','revisions','describe',revision,'--region='+r.REGION,'--format=json'))
        container=rev['spec']['containers'][0]
        values={e['name']:e for e in container.get('env',[])}
        if (rev.get('status',{}).get('imageDigest')!=image or rev['spec'].get('serviceAccountName')!=SA
            or values.get('AIONE_GOOGLE_CLIENT_ID',{}).get('value')!=config['googleClientId']
            or values.get('DB_NAME',{}).get('value')!=DB or values.get('AIONE_CANDIDATE_SQL_CONNECTION',{}).get('value')!=connection
            or values.get('DB_PASS',{}).get('valueFrom',{}).get('secretKeyRef',{}).get('name')!='aione-work-candidate-db-password'
            or any(k in values for k in ('DATABASE_URL','DB_HOST','INSTANCE_UNIX_SOCKET','DB_PORT'))):
            raise ValueError('Candidate revision database/identity mismatch')
        url=API.replace('https://','https://'+tag+'---')
        h=r.health(url,audience=API)
        r.validate_health(h,sha,enabled)
        if h['release'].get('isolation')!='work-candidate-v1' or h['release'].get('revision')!=revision:
            raise ValueError('Candidate isolation identity mismatch')
        expected=sorted(Path('data-code/migrations').glob('[0-9][0-9][0-9][0-9]_*.sql'))[-1].name[:4]
        if str((h.get('latestMigration') or {}).get('version'))!=expected:
            raise ValueError('Isolated schema mismatch; no automatic migration')
        if r.traffic(r.service())!=before:
            raise ValueError('Production traffic drift: stop acceptance')
        manifest[key]=dict(tag=tag,revision=revision,url=url)
    Path(output).write_text(json.dumps(manifest,indent=2)+'\n',encoding='utf-8')
    print('Isolated acceptance ready; production untouched; manifest cannot authorize cutover.')
