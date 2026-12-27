import copy
import importlib.util
import json
from pathlib import Path
import tempfile
import unittest
from unittest.mock import patch

spec = importlib.util.spec_from_file_location('release', Path(__file__).resolve().parents[2]/'infra/gcp/cloudbuild/work-home-release.py')
r = importlib.util.module_from_spec(spec)
spec.loader.exec_module(r)
SHA = 'a'*40
MANIFEST = dict(sha=SHA, image=r.IMAGE+'b'*64, service=r.SERVICE, project=r.PROJECT,
                previousTraffic={'old-one': 75, 'old-two': 25},
                candidate=dict(tag='candidate-'+SHA[:12], revision=r.SERVICE+'-002-new'),
                fallback=dict(tag='safe-'+SHA[:12], revision=r.SERVICE+'-001-safe'))
EVIDENCE = dict(sha=SHA, candidateRevision=MANIFEST['candidate']['revision'], fallbackRevision=MANIFEST['fallback']['revision'],
                frontendDeploymentId='dpl_reviewed', frontendSha=SHA, reviewedBy='test-operator',
                checks={k: True for k in r.CHECKS}, evidence={k:'test-fixture-evidence' for k in r.CHECKS})


def healthy(enabled):
    return dict(ok=True, database='connected', release=dict(releaseCommit=SHA, buildCommit=SHA, safetyVersion=r.SAFETY, enabled=enabled, attachmentsConfigured=True))


def state(t):
    rows=[dict(revisionName=k, percent=v) for k,v in t.items()]
    if t == {MANIFEST['fallback']['revision']:100}:
        rows.append(dict(revisionName=MANIFEST['fallback']['revision'],tag=MANIFEST['candidate']['tag'],percent=0))
    return dict(status=dict(traffic=rows))


class ReleaseTests(unittest.TestCase):
    def test_default_is_plan_only(self):
        with patch('sys.argv', ['release', 'cutover', '--sha', SHA]), patch.object(r, 'gcloud') as g:
            r.main(); g.assert_not_called()

    def test_execute_requires_exact_authorization(self):
        with patch('sys.argv', ['release', 'candidate', '--sha', SHA, '--execute']), patch.object(r, 'gcloud') as g:
            with self.assertRaises(SystemExit): r.main()
            g.assert_not_called()

    def test_no_cutover_on_missing_or_wrong_evidence(self):
        for change in [dict(frontendSha='c'*40), dict(checks={}), dict(evidence={}), dict(fallbackRevision='old-unsafe')]:
            with patch.object(r, 'gcloud') as g:
                with self.assertRaises(ValueError): r.cutover(MANIFEST, {**EVIDENCE, **change})
                g.assert_not_called()

    def test_full_traffic_map_and_drift(self):
        self.assertEqual(r.traffic(state(MANIFEST['previousTraffic'])), MANIFEST['previousTraffic'])
        with patch.object(r, 'verify_revision'), patch.object(r, 'service', return_value=state({'concurrent':100})), patch.object(r, 'set_traffic') as set_t:
            with self.assertRaises(ValueError): r.cutover(MANIFEST, EVIDENCE)
            set_t.assert_not_called()

    def test_http_200_unhealthy_rolls_back_and_retargets_candidate(self):
        for bad in [dict(ok=False, database='connected'), dict(ok=True, database='disconnected'), healthy(True)|{'release': {}}]:
            with patch.object(r, 'verify_revision'), patch.object(r, 'service', side_effect=[state(MANIFEST['previousTraffic']), state({MANIFEST['fallback']['revision']:100})]), patch.object(r, 'health', side_effect=[bad, healthy(False)]), patch.object(r, 'set_traffic') as set_t:
                with self.assertRaisesRegex(RuntimeError, 'verified safe fallback'): r.cutover(MANIFEST, EVIDENCE)
                self.assertEqual(set_t.call_args_list[-1].args, (MANIFEST['fallback']['revision'], MANIFEST['candidate']['tag']))

    def test_transport_failure_rolls_back(self):
        with patch.object(r, 'verify_revision'), patch.object(r, 'service', side_effect=[state(MANIFEST['previousTraffic']),state({MANIFEST['fallback']['revision']:100})]), patch.object(r, 'health', side_effect=[OSError('timeout'),healthy(False)]), patch.object(r, 'set_traffic') as set_t:
            with self.assertRaisesRegex(RuntimeError,'verified safe fallback'): r.cutover(MANIFEST,EVIDENCE)
            self.assertEqual(set_t.call_count,2)

    def test_successful_cutover_requires_semantic_health(self):
        with patch.object(r,'verify_revision'), patch.object(r,'service',side_effect=[state(MANIFEST['previousTraffic']),state({MANIFEST['candidate']['revision']:100})]), patch.object(r,'health',return_value=healthy(True)), patch.object(r,'set_traffic') as set_t:
            r.cutover(MANIFEST,EVIDENCE); set_t.assert_called_once_with(MANIFEST['candidate']['revision'])

    def test_rollback_refuses_newer_release(self):
        with patch.object(r,'service',return_value=state({'new-release':100})),patch.object(r,'set_traffic') as set_t:
            with self.assertRaises(ValueError): r.rollback(MANIFEST)
            set_t.assert_not_called()

    def test_old_unsafe_binary_rejected(self):
        with self.assertRaises(ValueError): r.validate_health(dict(ok=True,database='connected'),SHA,False)
        with self.assertRaises(ValueError): r.validate_manifest({**MANIFEST,'image':'mutable:latest'})

    def test_candidate_preflight_failure_never_deploys(self):
        with patch.object(r,'service',return_value=state(MANIFEST['previousTraffic'])),patch.object(r,'health',return_value=dict(ok=False)),patch.object(r,'gcloud') as g:
            with self.assertRaises(ValueError):r.candidate(SHA,MANIFEST['image'],'unused.json')
            g.assert_not_called()

    def test_candidate_only_no_traffic_mutation_and_no_migration(self):
        calls=[]
        def cloud(*args): calls.append(args); return ''
        states=[state(MANIFEST['previousTraffic'])]
        for key in ['fallback','candidate']:
            s=state(MANIFEST['previousTraffic']);s['status']['traffic'].append(dict(tag=MANIFEST[key]['tag'],revisionName=MANIFEST[key]['revision'],percent=0));states.append(s)
        version=sorted(Path('data-code/migrations').glob('[0-9][0-9][0-9][0-9]_*.sql'))[-1].name[:4]
        with tempfile.TemporaryDirectory() as d,patch.object(r,'service',side_effect=states),patch.object(r,'health',return_value=dict(ok=True,database='connected',latestMigration=dict(version=version))),patch.object(r,'verify_revision'),patch.object(r,'gcloud',side_effect=cloud):
            out=Path(d)/'manifest.json';r.candidate(SHA,MANIFEST['image'],out)
            self.assertEqual(json.loads(out.read_text())['previousTraffic'],MANIFEST['previousTraffic'])
        self.assertFalse(any('update-traffic' in a or '--args=run,db:migrate' in a for a in calls))
        deploys=[a for a in calls if a[:2]==('run','deploy')]
        self.assertEqual(len(deploys),2);self.assertTrue(all('--no-traffic' in a for a in deploys))


if __name__=='__main__':unittest.main()
