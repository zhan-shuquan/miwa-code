import assert from 'node:assert/strict';
import {selectionAssignmentFixture} from './selection-assignment-fixture.mjs';
const f=await selectionAssignmentFixture({richPreview:true});
const server=f.app.listen(0,'127.0.0.1');await new Promise(r=>server.once('listening',r));
const root='http://127.0.0.1:'+server.address().port+'/api/v1/selection-workspace/';
async function call(who,path,method='GET',body,status=200){const r=await fetch(root+path,{method,headers:{'content-type':'application/json','x-test-person':who},...(body?{body:JSON.stringify(body)}:{})});const v=await r.json();assert.equal(r.status,status,JSON.stringify(v));return v;}
try{
 const id='assignment-test-8',before=await call('86001','records/'+id);
 const reject={action:'reject',reason:'【隔离验收】不具备经营潜力',items:[{id,version:before.version}]};
 await call('86002','batch','POST',reject,404);
 await call('86001','batch','POST',{...reject,reason:''},400);
 await call('86001','batch','POST',reject);
 const after=await call('86001','records/'+id);
 assert.equal(after.archived,true);assert.deepEqual(after.data,before.data);assert.equal(after.selectionNo,before.selectionNo);
 assert.equal(after.decision.person,'86001');assert.equal(after.decision.reason,reject.reason);assert(after.decision.at);
 assert.equal((await f.pool.query('SELECT status FROM work_items WHERE id=$1',['selection-research:'+id])).rows[0].status,'cancelled');
 await call('86001','batch','POST',reject,409);
 assert.equal((await f.pool.query("SELECT count(*) FROM selection_workspace_events WHERE selection_id=$1 AND action='reject'",[id])).rows[0].count,'1');
 await call('86001','batch','POST',{action:'restore',items:[{id,version:after.version}]});
 assert.equal((await call('86001','records/'+id)).archived,false);
 const confirmed=await call('86000','records/assignment-test-9');
 await call('86000','batch','POST',{...reject,items:[{id:confirmed.id,version:confirmed.version}]},409);
 const other=await call('86000','records/assignment-test-7');
 await call('86000','pool/action','POST',{action:'abandon',ids:[other.id],versions:{[other.id]:other.version},reason:'暂无合适货源'});
 const noSource=await call('86000','records/'+other.id);assert.equal(noSource.archived,false);assert.equal(noSource.decision,undefined);
 console.log('PASS isolated rejection: owner-only, explicit reason, version conflict, one history event, archive/task cancellation, restore, confirmed protection, no-source remains distinct.');
}finally{server.closeAllConnections();await new Promise(r=>server.close(r));await f.close();}
