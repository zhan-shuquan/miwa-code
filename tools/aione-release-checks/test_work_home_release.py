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

    def test_isolated_manifest_cannot_cutover_or_rollback(self):
        m={**MANIFEST,'kind':'isolated-acceptance-only'}
        with patch.object(r,'gcloud') as g:
            for action in [lambda:r.cutover(m,EVIDENCE),lambda:r.rollback(m)]:
                with self.assertRaisesRegex(ValueError,'Isolated acceptance'): action()
            g.assert_not_called()

    def test_candidate_uses_only_dedicated_resources(self):
        from datetime import datetime,timedelta,timezone
        config=dict(googleClientId='123456-test.apps.googleusercontent.com',origin='https://reviewed-candidate.vercel.app',expires=(datetime.now(timezone.utc)+timedelta(hours=1)).isoformat())
        calls=[];current_tag=''; enabled=False; readback_client=config['googleClientId']
        version=sorted(Path('data-code/migrations').glob('[0-9][0-9][0-9][0-9]_*.sql'))[-1].name[:4]
        def cloud(*args):
            nonlocal current_tag,enabled
            calls.append(args)
            if args[:3]==('sql','instances','describe'):return json.dumps(dict(connectionName='miwa-aione:asia-northeast1:aione-work-candidate',state='RUNNABLE',settings=dict(ipConfiguration=dict(ipv4Enabled=False,privateNetwork='projects/miwa-aione/global/networks/aione-work-candidate-vpc'))))
            if args[:4]==('compute','networks','subnets','describe'):return json.dumps(dict(network='projects/miwa-aione/global/networks/aione-work-candidate-vpc',privateIpGoogleAccess=True))
            if args[:3]==('run','services','get-iam-policy'):return '{"bindings":[]}'
            if args[:2]==('run','deploy'):
                current_tag=next(a.split('=',1)[1] for a in args if a.startswith('--tag='));enabled=current_tag.startswith('candidate-')
            if args[:3]==('run','services','describe'):return json.dumps(dict(status=dict(url='https://aione-work-candidate-jjlnxogxta-an.a.run.app',traffic=[dict(tag=current_tag,revisionName='aione-work-candidate-001')]) ))
            if args[:3]==('run','revisions','describe'):return json.dumps(dict(status=dict(imageDigest=MANIFEST['image']),spec=dict(serviceAccountName='aione-work-candidate@miwa-aione.iam.gserviceaccount.com',containers=[dict(env=[dict(name='AIONE_GOOGLE_CLIENT_ID',value=readback_client),dict(name='DB_NAME',value='aione_work_candidate'),dict(name='AIONE_CANDIDATE_SQL_CONNECTION',value='miwa-aione:asia-northeast1:aione-work-candidate'),dict(name='DB_PASS',valueFrom=dict(secretKeyRef=dict(name='aione-work-candidate-db-password')))])])))
            return ''
        def health(*args,**kwargs):
            h=healthy(enabled);h['release'].update(isolation='work-candidate-v1',revision='aione-work-candidate-001');h['latestMigration']=dict(version=version);return h
        with tempfile.TemporaryDirectory() as d,patch.object(r,'service',return_value=state(MANIFEST['previousTraffic'])),patch.object(r,'health',side_effect=health),patch.object(r,'gcloud',side_effect=cloud):
            out=Path(d)/'manifest.json';r.candidate(SHA,MANIFEST['image'],out,config)
            m=json.loads(out.read_text());self.assertEqual(m['kind'],'isolated-acceptance-only');self.assertEqual(m['database'],'aione_work_candidate')
        successful_calls=list(calls)
        for readback_client in [None, '999-wrong.apps.googleusercontent.com']:
            with tempfile.TemporaryDirectory() as d,patch.object(r,'service',return_value=state(MANIFEST['previousTraffic'])),patch.object(r,'health') as h,patch.object(r,'gcloud',side_effect=cloud):
                out=Path(d)/'manifest.json'
                with self.assertRaisesRegex(ValueError,'identity mismatch'):r.candidate(SHA,MANIFEST['image'],out,config)
                self.assertFalse(out.exists());h.assert_not_called()
        # Inspect successful preparation separately from failed readback probes.
        calls=successful_calls
        mutations=[a for a in calls if 'deploy' in a or 'execute' in a]
        self.assertTrue(mutations)
        for args in mutations:
            command=' '.join(args)
            for forbidden in ['aione-pg-dev','aione-db-password-dev','aione-runtime@','aione-backend-current','db:migrate','update-traffic','--update-env-vars']:
                self.assertNotIn(forbidden,command)
        deploys=[a for a in calls if a[:2]==('run','deploy')]
        self.assertEqual(len(deploys),2);self.assertTrue(all('--no-traffic' in a and '--no-allow-unauthenticated' in a for a in deploys))
        jobs=[a for a in calls if a[:3]==('run','jobs','deploy')]
        for args in deploys+jobs:
            for flag in ['--network=aione-work-candidate-vpc','--subnet=aione-work-candidate-subnet','--vpc-egress=private-ranges-only','--cpu=1','--memory=512Mi']:self.assertIn(flag,args)
        for args in deploys:
            self.assertIn('AIONE_GOOGLE_CLIENT_ID='+config['googleClientId'], ' '.join(args))
            self.assertIn('--clear-cloudsql-instances',args)
            self.assertNotIn('INSTANCE_UNIX_SOCKET',' '.join(args))
            for flag in ['--min=0','--max=1','--max-instances=1','--concurrency=4','--cpu-throttling','--no-cpu-boost']:self.assertIn(flag,args)
        for args in jobs:
            for flag in ['--tasks=1','--parallelism=1','--max-retries=0']:self.assertIn(flag,args)


    def test_public_candidate_sql_stops_before_mutations(self):
        from datetime import datetime,timedelta,timezone
        config=dict(googleClientId='123456-test.apps.googleusercontent.com',origin='https://reviewed-candidate.vercel.app',expires=(datetime.now(timezone.utc)+timedelta(hours=1)).isoformat())
        for ip in [dict(ipv4Enabled=True,privateNetwork='projects/miwa-aione/global/networks/aione-work-candidate-vpc'),dict(ipv4Enabled=False,privateNetwork='projects/miwa-aione/global/networks/default')]:
            with patch.object(r,'service',return_value=state(MANIFEST['previousTraffic'])),patch.object(r,'gcloud',return_value=json.dumps(dict(connectionName='miwa-aione:asia-northeast1:aione-work-candidate',state='RUNNABLE',settings=dict(ipConfiguration=ip)))) as g:
                with self.assertRaisesRegex(ValueError,'private-only'):r.candidate(SHA,MANIFEST['image'],'unused.json',config)
                self.assertEqual(g.call_count,1)

    def test_invalid_google_client_stops_before_cloud_calls(self):
        from datetime import datetime,timedelta,timezone
        base=dict(origin='https://reviewed-candidate.vercel.app',expires=(datetime.now(timezone.utc)+timedelta(hours=1)).isoformat())
        for value in [None, '', 'wrong', '123-x.apps.googleusercontent.com,DB_NAME=production', '123-x.apps.googleusercontent.com\n']:
            with patch.object(r,'gcloud') as g:
                with self.assertRaises(ValueError):r.candidate(SHA,MANIFEST['image'],'unused.json',{**base,'googleClientId':value})
                g.assert_not_called()
        with patch.object(r,'gcloud') as g:
            with self.assertRaises(ValueError):r.candidate(SHA,MANIFEST['image'],'unused.json',base)
            g.assert_not_called()

    def test_invalid_candidate_config_has_no_cloud_calls(self):
        for c in [{},dict(origin='https://aione.miwa-happyhouse.com',expires='2099-01-01T00:00:00Z'),dict(origin='https://x.vercel.app',expires='2020-01-01T00:00:00Z')]:
            with patch.object(r,'gcloud') as g:
                with self.assertRaises(ValueError):r.candidate(SHA,MANIFEST['image'],'unused.json',c)
                g.assert_not_called()


if __name__=='__main__':unittest.main()
