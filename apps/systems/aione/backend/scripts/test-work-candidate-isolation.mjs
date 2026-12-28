import assert from 'node:assert/strict';
import express from 'express';
import {candidateAccess} from '../../api/work-candidate-access.js';
import proxy from '../../proxy.js';
import {assertWorkCandidateConfig,assertWorkCandidateDatabase,createWorkCandidatePool,workCandidateBoundary} from '../src/services/work-candidate-isolation.js';
const token='synthetic-test-only-'.repeat(3),sha='a'.repeat(40);
const front={AIONE_WORK_CANDIDATE:'true',AIONE_RELEASE_CANDIDATE_SHA:sha,VERCEL_GIT_COMMIT_SHA:sha,VERCEL_ENV:'production',AIONE_CANDIDATE_ACCESS_TOKEN:token,AIONE_CANDIDATE_ACCESS_EXPIRES:new Date(Date.now()+3600000).toISOString()};
const headers={authorization:'Basic '+Buffer.from('candidate:'+token).toString('base64')};
assert.equal(candidateAccess(headers,front),null);
for(const env of [{...front,AIONE_RELEASE_CANDIDATE_SHA:''},{...front,VERCEL_GIT_COMMIT_SHA:'b'.repeat(40)},{...front,AIONE_CANDIDATE_ACCESS_TOKEN:''},{...front,AIONE_CANDIDATE_ACCESS_EXPIRES:'2020-01-01'}])assert.equal(candidateAccess(headers,env).status,503);
for(const h of [{},{authorization:'Basic forged'},{'x-middleware-subrequest':'proxy',cookie:'candidate='+token}])assert.equal(candidateAccess(h,front).status,401);
assert.equal(candidateAccess({},{}),null);
const original={...process.env};Object.assign(process.env,front);
try{
 for(const path of ['/','/index.html','/js/miwa-system.js','/api/aione-bridge?__aione_path=v1/work-home','/favicon.ico']) {
  const denied=proxy(new Request('https://candidate.example'+path));assert.equal(denied.status,401);assert.equal(denied.headers.get('cache-control'),'no-store');
  const allowed=proxy(new Request('https://candidate.example'+path,{headers}));assert.equal(allowed.headers.get('x-middleware-next'),'1');assert.equal(allowed.headers.get('cache-control'),'private, no-store');
 }
}finally{for(const k of Object.keys(front)){if(original[k]===undefined)delete process.env[k];else process.env[k]=original[k];}}
const env={...front,K_SERVICE:'aione-work-candidate',DB_NAME:'aione_work_candidate',DB_USER:'aione_work_candidate',AIONE_CANDIDATE_SQL_CONNECTION:'miwa-aione:asia-northeast1:aione-work-candidate',AIONE_WORK_ATTACHMENT_BUCKET:'miwa-aione-work-candidate-attachments',AIONE_EMPLOYEE_AUTH_ENABLED:'true',AIONE_ALLOW_PREVIEW_ACTOR:'false',AIONE_ALLOW_SYSTEM_WRITES:'false'};
assertWorkCandidateDatabase({database:'aione_work_candidate',db_user:'aione_work_candidate'},env);
for(const ctx of [{database:'aione',db_user:'aione_work_candidate'},{database:'aione_work_candidate',db_user:'aione_app'}])assert.throws(()=>assertWorkCandidateDatabase(ctx,env));
assert.equal(assertWorkCandidateConfig(env),true);assert.equal(assertWorkCandidateConfig({}),false);
let connectorOptions,closed=0,created=0;
class FakeConnector {async getOptions(options){connectorOptions=options;return {stream:'encrypted-private-stream'};}close(){closed++;}}
class FakePool {constructor(options){this.options=options;created++;}async end(){}}
const candidatePool=await createWorkCandidatePool(FakePool,env,async()=>({Connector:FakeConnector}));
assert.deepEqual(connectorOptions,{instanceConnectionName:'miwa-aione:asia-northeast1:aione-work-candidate',ipType:'PRIVATE'});
assert.equal(candidatePool.options.stream,'encrypted-private-stream');assert.equal(candidatePool.options.max,2);
assert.equal(candidatePool.options.host,undefined);assert.equal(candidatePool.options.database,'aione_work_candidate');
await candidatePool.end();assert.equal(closed,1);
class FailingConnector extends FakeConnector {async getOptions(){throw Error('private path unavailable');}}
await assert.rejects(()=>createWorkCandidatePool(FakePool,env,async()=>({Connector:FailingConnector})),/private path unavailable/);
assert.equal(created,1);assert.equal(closed,2);
assert.equal(await createWorkCandidatePool(FakePool,{},()=>{throw Error('production must not load connector');}),null);
for(const bad of [{AIONE_CANDIDATE_SQL_CONNECTION:'miwa-aione:asia-northeast1:aione-pg-dev'},{INSTANCE_UNIX_SOCKET:'/cloudsql/miwa-aione:asia-northeast1:aione-work-candidate'},{DB_PORT:'5432'}])await assert.rejects(()=>createWorkCandidatePool(FakePool,{...env,...bad},()=>{throw Error('must reject before connector');}),/Invalid isolated/);
for(const bad of [{DB_NAME:'aione'},{DATABASE_URL:'postgres://production'},{DB_HOST:'localhost'},{INSTANCE_UNIX_SOCKET:'/cloudsql/miwa-aione:asia-northeast1:aione-pg-dev'},{AIONE_WORK_CANDIDATE:''},{AIONE_CONNECTOR_TOKEN:'production'},{AIONE_WORK_ATTACHMENT_BUCKET:'miwa-aione-work-attachments'}])assert.throws(()=>assertWorkCandidateConfig({...env,...bad}));
const app=express();let reached=0;app.use((req,res,next)=>workCandidateBoundary(req,res,next,env));app.use((_req,res)=>{reached++;res.json({ok:true});});
const server=await new Promise(resolve=>{const s=app.listen(0,'127.0.0.1',()=>resolve(s));});const base='http://127.0.0.1:'+server.address().port;
try{
 assert.equal((await fetch(base+'/api/v1/work-home')).status,403);
 for(const path of ['/api/v1/integrations/rakuten','/api/v1/employee-auth-admin','/api/v1/selection-candidate/mode','/api/v1/ai-secretary'])assert.equal((await fetch(base+path,{headers:{'x-aione-work-candidate-access':token}})).status,403);
 assert.equal(reached,0);
 assert.equal((await fetch(base+'/api/v1/auth/google',{method:'POST'})).status,403);
 assert.equal((await fetch(base+'/api/v1/auth/google',{headers:{'x-aione-work-candidate-access':token}})).status,403);
 for(const path of ['/api/v1/auth/google-bind','/api/v1/auth/google/extra'])assert.equal((await fetch(base+path,{method:'POST',headers:{'x-aione-work-candidate-access':token}})).status,403);
 assert.equal((await fetch(base+'/api/v1/auth/google',{method:'POST',headers:{'x-aione-work-candidate-access':token}})).status,200);
 assert.equal(reached,1);
 for(const path of ['/api/v1/auth/login','/api/v1/work-home','/api/v1/work-home/id/evidence'])assert.equal((await fetch(base+path,{headers:{'x-aione-work-candidate-access':token}})).status,200);
 env.AIONE_CANDIDATE_ACCESS_EXPIRES='2020-01-01';assert.equal((await fetch(base+'/api/v1/work-home',{headers:{'x-aione-work-candidate-access':token}})).status,403);
}finally{server.closeAllConnections();await new Promise(resolve=>server.close(resolve));}
console.log('PASS: all-path access/expiry/version, API defense, isolated database fail-closed, outbound route denial; production unchanged');
