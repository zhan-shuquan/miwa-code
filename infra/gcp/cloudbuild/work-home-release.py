"""Candidate-only preparation and separately authorized traffic operations.

No action defaults to execution. The manifest/evidence are review artifacts, not
credentials: IAM and the operator's separate approval remain mandatory.
"""
import argparse
from types import SimpleNamespace
import json
import re
import subprocess
import urllib.request
from pathlib import Path

PROJECT = 'miwa-aione'
REGION = 'asia-northeast1'
SERVICE = 'aione-backend-current'
BUCKET = 'miwa-aione-work-attachments'
SA = 'aione-runtime@miwa-aione.iam.gserviceaccount.com'
SAFETY = 'private-work-v1'
API = 'https://aione-backend-current-jjlnxogxta-an.a.run.app'
IMAGE = 'asia-northeast1-docker.pkg.dev/miwa-aione/aione/aione-backend@sha256:'


def gcloud(*args):
    return subprocess.check_output(['gcloud', *args, '--project='+PROJECT], text=True).strip()


def service():
    return json.loads(gcloud('run', 'services', 'describe', SERVICE, '--region='+REGION, '--format=json'))


def traffic(s):
    # Capture every serving revision, excluding tagged 0%-traffic entries.
    return {t['revisionName']: t['percent'] for t in s['status']['traffic'] if t.get('percent', 0)}


def health(url, audience=API):
    token = gcloud('auth', 'print-identity-token', '--audiences='+audience)
    req = urllib.request.Request(url+'/health', headers={'Authorization': 'Bearer '+token})
    with urllib.request.urlopen(req, timeout=30) as response:
        return json.load(response)


def validate_health(h, sha, enabled):
    r = h.get('release', {})
    if not (h.get('ok') is True and h.get('database') == 'connected'
            and r.get('releaseCommit') == sha and r.get('buildCommit') == sha and r.get('safetyVersion') == SAFETY
            and r.get('enabled') is enabled and r.get('attachmentsConfigured') is True):
        raise ValueError('Release health/identity/activation contract failed')


def revision_url(tag):
    return 'https://'+tag+'---aione-backend-current-jjlnxogxta-an.a.run.app'


def validate_manifest(m):
    if m.get('kind') == 'isolated-acceptance-only':
        raise ValueError('Isolated acceptance cannot authorize production traffic')
    sha = m.get('sha', '')
    if not re.fullmatch('[a-f0-9]{40}', sha):
        raise ValueError('Full commit SHA required')
    if not re.fullmatch(re.escape(IMAGE)+'[a-f0-9]{64}', m.get('image', '')):
        raise ValueError('Immutable CURRENT image digest required')
    if m.get('service') != SERVICE or m.get('project') != PROJECT:
        raise ValueError('Wrong release target')
    for key in ['candidate', 'fallback']:
        expected = ('candidate-' if key == 'candidate' else 'safe-')+sha[:12]
        if m.get(key, {}).get('tag') != expected or not re.fullmatch(SERVICE+'-[a-z0-9-]+', m[key].get('revision', '')):
            raise ValueError('Invalid revision or tag')
    if not m.get('previousTraffic') or sum(m['previousTraffic'].values()) != 100:
        raise ValueError('Full previous traffic map required')
    return sha


def verify_revision(item, m, enabled):
    rev = json.loads(gcloud('run', 'revisions', 'describe', item['revision'], '--region='+REGION, '--format=json'))
    image = rev.get('status', {}).get('imageDigest')
    if image != m['image']:
        raise ValueError('Revision image does not match reviewed manifest')
    h = health(revision_url(item['tag']))
    validate_health(h, m['sha'], enabled)
    if h['release'].get('revision') != item['revision']:
        raise ValueError('Tag moved to a different revision')


def candidate(sha, image, output, config=None):
    if config is None:
        raise ValueError('Explicit isolated candidate config required')
    import importlib.util
    spec = importlib.util.spec_from_file_location('work_candidate', Path(__file__).with_name('work_candidate.py'))
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    module.prepare(SimpleNamespace(**{k:globals()[k] for k in ['gcloud','service','traffic','health','validate_health','IMAGE','PROJECT','REGION']}), sha, image, output, config)


CHECKS = ['desktopAB', 'privatePermissions', 'attachmentBytes', 'retryRecovery',
          'oldBusiness', 'fallbackReadOnly', 'backupRecovery', 'schemaMatched']


def validate_evidence(e, m):
    if (e.get('sha') != m['sha'] or e.get('candidateRevision') != m['candidate']['revision']
            or e.get('fallbackRevision') != m['fallback']['revision']
            or not re.fullmatch('dpl_[A-Za-z0-9]+', e.get('frontendDeploymentId', ''))
            or e.get('frontendSha') != m['sha'] or not e.get('reviewedBy')
            or any(e.get('checks', {}).get(k) is not True for k in CHECKS)
            or any(not e.get('evidence', {}).get(k) for k in CHECKS)):
        raise ValueError('Reviewed, version-paired acceptance evidence missing')


def set_traffic(revision, disable_tag=None):
    gcloud('run', 'services', 'update-traffic', SERVICE, '--region='+REGION,
           '--to-revisions='+revision+'=100', *(['--update-tags='+disable_tag+'='+revision] if disable_tag else []), '--quiet')


def verify_safe_serving(m):
    s = service()
    if (traffic(s) != {m['fallback']['revision']: 100}
            or not any(t.get('tag') == m['candidate']['tag'] and t.get('revisionName') == m['fallback']['revision'] for t in s['status']['traffic'])):
        raise RuntimeError('Safe fallback traffic/tag verification failed; operator intervention required')


def cutover(m, e):
    validate_manifest(m)
    validate_evidence(e, m)
    verify_revision(m['fallback'], m, False)
    verify_revision(m['candidate'], m, True)
    if traffic(service()) != m['previousTraffic']:
        raise ValueError('Production traffic drift: regenerate/review manifest before cutover')
    # The mutation itself can fail after having reached the API; any failure
    # after attempting it falls back to the reviewed safe binary.
    try:
        set_traffic(m['candidate']['revision'])
        validate_health(health(API), m['sha'], True)
        if traffic(service()) != {m['candidate']['revision']: 100}:
            raise ValueError('Cutover traffic mismatch')
    except Exception:
        # Also retire the active candidate tag used by the staged frontend;
        # moving default traffic alone would leave that write path enabled.
        set_traffic(m['fallback']['revision'], m['candidate']['tag'])
        validate_health(health(API), m['sha'], False)
        verify_safe_serving(m)
        raise RuntimeError('Cutover failed; verified safe fallback now serves 100%') from None


def rollback(m):
    validate_manifest(m)
    current = traffic(service())
    if current not in [{m['candidate']['revision']: 100}, {m['fallback']['revision']: 100}]:
        raise ValueError('Newer/different release is serving: refuse stale rollback')
    verify_revision(m['fallback'], m, False)
    set_traffic(m['fallback']['revision'], m['candidate']['tag'])
    validate_health(health(API), m['sha'], False)
    verify_safe_serving(m)


def main():
    p = argparse.ArgumentParser()
    p.add_argument('action', choices=['candidate', 'cutover', 'rollback'])
    p.add_argument('--sha', required=True)
    p.add_argument('--image')
    p.add_argument('--candidate-config')
    p.add_argument('--manifest', default='release-manifest.json')
    p.add_argument('--evidence')
    p.add_argument('--execute', action='store_true')
    p.add_argument('--approved-sha')
    a = p.parse_args()
    if not a.execute:
        print('PLAN ONLY: '+a.action+' '+a.sha+'. No cloud calls or changes.'); return
    if a.approved_sha != a.sha:
        p.error('Execution requires separate operator approval of this exact SHA')
    if a.action == 'candidate':
        if not a.candidate_config: p.error('Candidate config required')
        candidate(a.sha, a.image or '', a.manifest, json.loads(Path(a.candidate_config).read_text(encoding='utf-8')))
    else:
        m = json.loads(Path(a.manifest).read_text(encoding='utf-8'))
        if validate_manifest(m) != a.sha:
            p.error('Manifest SHA differs from approved SHA')
        if a.action == 'cutover':
            if not a.evidence: p.error('Reviewed evidence file required')
            cutover(m, json.loads(Path(a.evidence).read_text(encoding='utf-8')))
        else:
            rollback(m)


if __name__ == '__main__':
    main()
