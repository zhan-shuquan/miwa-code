"""Runs the production switch step of deploy-current.yaml against stand-in gcloud and curl."""
import json
import os
from pathlib import Path
import re
import subprocess
import sys
import tempfile
import unittest

ROOT = Path(__file__).resolve().parents[2]
SHA = 'a' * 40
STUB = '''#!{python}
import json, os, sys
from pathlib import Path
state = Path(os.environ['STATE']); s = json.loads(state.read_text()); a = sys.argv[1:]; tool = Path(sys.argv[0]).name
opt = lambda k: next((v.split('=', 1)[1] for v in a if v.startswith(k + '=')), '')
if tool == 'curl':
    url = a[-1]
    name = s['serving'] if url.startswith('https://service') else url.split('/')[2]
    live = s['revisions'][name]
    if url.startswith('https://service') and live == 'true' and s['breakLive']: sys.exit(22)
    print(json.dumps(dict(ok=True, database=s['database'], release=dict(releaseCommit='{sha}', buildCommit='{sha}', enabled=live == 'true'))))
elif a[:2] == ['info', '--format=value(basic.python_location)']: print(sys.executable)
elif a[:2] == ['run', 'deploy']:
    assert '--no-traffic' in a and '--no-allow-unauthenticated' in a
    env = dict(v.split('=', 1) for v in opt('--update-env-vars')[3:].split('@'))
    assert env['AIONE_LISTING_FLOW_PILOT'] == 'true' and env['AIONE_LISTING_FLOW_HOLD'] == 'zjl400'
    assert env['AIONE_WORK_HOME_V11_ENABLED'] == env['AIONE_LISTING_FLOW_ENABLED']
    s['revisions'][opt('--tag')] = env['AIONE_WORK_HOME_V11_ENABLED']
elif a[:3] == ['run', 'services', 'update-traffic']: s['serving'] = opt('--to-revisions').split('=')[0]; s['switches'].append(s['serving'])
elif a[:3] == ['run', 'services', 'describe']:
    print(json.dumps(dict(status=dict(url='https://service', traffic=[dict(revisionName=k, tag=k, url='https://' + k) for k in s['revisions']]))))
state.write_text(json.dumps(s))
'''


def release(**change):
    text = (ROOT / 'infra/gcp/cloudbuild/deploy-current.yaml').read_text(encoding='utf-8')
    step = text.split('id: candidate-deploy-health-cutover')[1].split('- |\n')[1].split('\noptions:')[0]
    script = re.sub(r'(?<!\$)\$\{?(COMMIT_SHA|SHORT_SHA)\}?', lambda m: SHA if m[1] == 'COMMIT_SHA' else SHA[:7], step).replace('$$', '$')
    with tempfile.TemporaryDirectory() as d:
        state = Path(d) / 'state.json'
        state.write_text(json.dumps(dict(revisions={}, serving='old', switches=[], database='connected', breakLive=False) | change))
        for tool in ['gcloud', 'curl']:
            f = Path(d) / tool
            f.write_text(STUB.replace('{python}', sys.executable).replace('{sha}', SHA))
            f.chmod(0o755)
        run = subprocess.run(['bash', '-ceu', script], cwd=ROOT, env={**os.environ, 'PATH': d + ':' + os.environ['PATH'], 'STATE': str(state)}, capture_output=True, text=True)
        return run, json.loads(state.read_text())['switches']


class ProductionReleaseTests(unittest.TestCase):
    def test_healthy_release_serves_the_live_revision(self):
        run, switches = release()
        self.assertEqual((run.returncode, switches), (0, ['candidate-aaaaaaa']), run.stderr)

    def test_unhealthy_revision_never_receives_traffic(self):
        run, switches = release(database='disconnected')
        self.assertNotEqual(run.returncode, 0)
        self.assertEqual(switches, [])

    def test_failure_after_the_switch_serves_the_safe_revision(self):
        run, switches = release(breakLive=True)
        self.assertEqual((run.returncode, switches), (30, ['candidate-aaaaaaa', 'safe-aaaaaaa']), run.stderr)


if __name__ == '__main__':
    unittest.main()
