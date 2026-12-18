import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {selectionAssignmentFixture} from './selection-assignment-fixture.mjs';
const f=await selectionAssignmentFixture(),server=f.app.listen(0,'127.0.0.1');await new Promise(r=>server.once('listening',r));
const base='http://127.0.0.1:'+server.address().port+'/api/v1/selection-workspace/pool';
const call=async(who,path,method='GET',body,status=200)=>{const r=await fetch(base+path,{method,signal:AbortSignal.timeout(15000),headers:{'x-test-person':who,'content-type':'application/json'},...(body?{body:JSON.stringify(body)}:{})});const value=await r.json();assert.equal(r.status,status,JSON.stringify(value));return value;};
const root='/records/assignment-test-1/interactions';
try{
 for(const kind of ['like','follow','favorite'])await Promise.all([1,2,3].map(()=>call('86001',root+'/reactions/'+kind,'PUT',{active:true})));
 let state=await call('86000',root);assert.equal(state.reactions.length,3);const list=await call('86000','/records?scope=all');assert.equal(list.items.find(r=>r.id==='assignment-test-1').interactions.length,3);assert(!state.people.some(p=>p.id==='86006'));
 const payload={kind:'comment',body:'合成评论 <script>不得执行</script>',requestId:randomUUID(),recipients:['86001']};
 const first=await call('86000',root+'/messages','POST',payload,201);await Promise.all([1,2,3].map(()=>call('86000',root+'/messages','POST',payload,201)));
 await call('86000',root+'/messages','POST',{...payload,body:'changed'},409);
 await call('86001',root+'/messages','POST',{kind:'comment',body:'合成回复',parentId:first.id,requestId:randomUUID(),recipients:['86000']},201);
 await call('86000','/records/assignment-test-2/interactions/messages','POST',{kind:'comment',body:'跨对象回复',parentId:first.id,requestId:randomUUID()},400);
 await call('86000',root+'/messages','POST',{kind:'share',body:'合成分享',requestId:randomUUID(),recipients:['86001']},201);
 state=await call('86001',root);assert.equal(state.messages.length,3);assert.equal(state.messages[1].parent_id,first.id);
 assert.equal((await call('86001','/interaction-notices')).items.length,2);assert.equal((await call('86002','/interaction-notices')).items.length,0);
 await call('86000','/action','POST',{action:'assign',ids:['assignment-test-1'],owner:'86001',versions:{'assignment-test-1':1}});
 await call('86002',root,'GET',null,404);await call('86002',root+'/reactions/like','PUT',{active:true},404);
 for(const target of ['86002','86006'])await call('86000',root+'/messages','POST',{kind:'share',body:'越权分享',requestId:randomUUID(),recipients:[target]},403);
 await call('86001',root+'/reactions/like','PUT',{active:false});state=await call('86001',root);assert.equal(state.reactions.filter(r=>r.reaction_type==='like').length,0);
 await call('86000','/action','POST',{action:'assign',ids:['assignment-test-1'],owner:'86002',versions:{'assignment-test-1':2},confirmReassignment:true});
 assert.equal((await call('86001','/interaction-notices')).items.length,0,'revoked access hides prior links');
 assert.equal(Number((await f.pool.query('SELECT count(*) FROM object_messages')).rows[0].count),3);
 assert.equal(Number((await f.pool.query("SELECT count(*) FROM work_items WHERE related_object_id='assignment-test-1'")).rows[0].count),1,'no duplicate tasks');
 console.log('PASS isolated persistent reactions/comments/replies/shares/mentions, retries, cross-object and recipient authorization, revoked access, no extra tasks.');
}finally{server.closeAllConnections();server.close();await f.close();}
