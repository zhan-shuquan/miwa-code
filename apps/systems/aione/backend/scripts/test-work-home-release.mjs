import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {workHomeFixture} from './work-home-p0-fixture.mjs';
import {workHomeRelease} from '../src/services/work-home-release.js';
import {workHomeReleaseTarget} from '../../api/work-home-release-target.js';
import {setWorkAttachmentTestStorage} from '../src/services/work-home-attachment.js';
assert.equal(workHomeRelease({}).enabled,false);
assert.equal(workHomeRelease({AIONE_WORK_HOME_V11_ENABLED:'TRUE'}).enabled,false);
assert.equal(workHomeRelease({AIONE_WORK_HOME_V11_ENABLED:'true'}).enabled,true);
const sha='a'.repeat(40);
assert.equal(workHomeReleaseTarget({}),null);
for(const env of [
  {VERCEL_ENV:'preview',VERCEL_GIT_COMMIT_SHA:sha},
  {VERCEL_ENV:'production',VERCEL_GIT_COMMIT_SHA:'b'.repeat(40)},
])assert.throws(()=>workHomeReleaseTarget({...env,AIONE_RELEASE_CANDIDATE_SHA:sha}));
assert.match(workHomeReleaseTarget({VERCEL_ENV:'production',VERCEL_GIT_COMMIT_SHA:sha,AIONE_RELEASE_CANDIDATE_SHA:sha}).url,/^https:\/\/candidate-aaaaaaaaaaaa---aione-backend-current/);
const f=await workHomeFixture();
const call=async(path,body,method='POST',actor='release-owner')=>{
 const r=await fetch(f.base+'/api/v1'+path,{method:body===undefined?'GET':method,headers:{'Content-Type':'application/json','x-test-person':actor},...(body===undefined?{}:{body:JSON.stringify(body)})});
 return {status:r.status,data:await r.json()};
};
try{
 assert.equal((await call('/work-home/runtime')).data.enabled,true);
 const c=await call('/work-home',{content:'非业务成果：发布回退验收',requestId:randomUUID(),homeId:'business-home'});
 assert.equal(c.status,201);const id=c.data.workItem.id;
 const start=await call('/work-home/'+id+'/start',{requestId:randomUUID(),recordVersion:c.data.workItem.recordVersion});assert.equal(start.status,200);
 const bytes=Buffer.from('Private attachment remains readable after feature rollback.');
 const e=await call('/work-home/'+id+'/evidence',{requestId:randomUUID(),recordVersion:start.data.workItem.recordVersion,attachment:{name:'release.txt',mimeType:'text/plain',base64:bytes.toString('base64')}});assert.equal(e.status,201);
 process.env.AIONE_WORK_HOME_V11_ENABLED='false';
 assert.equal((await call('/work-home/runtime')).data.enabled,false);
 assert.equal((await call('/work-home',{content:'blocked',requestId:randomUUID()})).status,503);
 for(const [suffix,method] of [['plan','PATCH'],['evidence','POST'],['complete','POST'],['start','POST']]){
  const x=await call('/work-home/'+id+'/'+suffix,{requestId:randomUUID(),recordVersion:e.data.recordVersion,summary:'blocked',resultSummary:'blocked'},method);assert.equal(x.status,503,suffix+JSON.stringify(x));
 }
 assert.equal((await call('/work-home/'+id+'/execution')).status,200);
 assert.equal((await call('/work-home/'+id+'/evidence',{summary:'unauthorized'},'POST','other-person')).status,403);
 const path='/work-home/'+id+'/attachments/'+e.data.evidence.id;
 const read=await call(path);assert.deepEqual(Buffer.from(read.data.base64,'base64'),bytes);
 assert.equal((await call(path,undefined,'GET','other-person')).status,403);
 assert.equal((await call('/work-evidence?workItemId='+id,undefined,'GET','other-person')).data.items.length,0);
 assert.equal((await call('/work-items/'+id,undefined,'GET','other-person')).status,403);
 process.env.AIONE_WORK_HOME_V11_ENABLED='true';
 const retry=await call('/work-home/'+id+'/evidence',{requestId:randomUUID(),recordVersion:e.data.recordVersion,summary:'writes resumed after deliberate re-enable'});assert.equal(retry.status,201);
 // Failure must not create evidence or consume the version/request receipt.
 const upload={requestId:randomUUID(),recordVersion:retry.data.recordVersion,attachment:{name:'failure.txt',mimeType:'text/plain',base64:bytes.toString('base64')}};
 setWorkAttachmentTestStorage(undefined);delete process.env.AIONE_WORK_ATTACHMENT_BUCKET;
 assert.equal((await call('/work-home/'+id+'/evidence',upload)).status,503);
 setWorkAttachmentTestStorage({put:async()=>{},get:async()=>Buffer.from('corrupt')});
 assert.equal((await call('/work-home/'+id+'/evidence',upload)).status,502);
 assert.equal((await call('/work-home/'+id+'/execution')).data.workItem.recordVersion,retry.data.recordVersion);
 const objects=new Map();setWorkAttachmentTestStorage({put:async(k,b)=>objects.set(k,b),get:async k=>objects.get(k)});
 const recovered=await call('/work-home/'+id+'/evidence',upload);assert.equal(recovered.status,201);
 const replay=await call('/work-home/'+id+'/evidence',upload);assert.equal(replay.data.evidence.id,recovered.data.evidence.id);
 console.log('PASS: release defaults, paired target, manual write freeze, retained private reads and attachments, permission isolation, re-enable');
 console.log('PASS: absent storage and corrupt readback fail without DB mutation; exact retry succeeds once');
}finally{await f.close();}
