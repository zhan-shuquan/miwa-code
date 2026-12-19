import assert from 'node:assert/strict';
import {selectionAssignmentFixture} from './selection-assignment-fixture.mjs';
import {recordSelectionWork} from '../src/services/selection-workflow.js';
import {syncResearchTask} from '../src/services/selection-pool-service.js';
const connectorToken=crypto.randomUUID();
const f=await selectionAssignmentFixture({connectorToken}),server=f.app.listen(0,'127.0.0.1');await new Promise(r=>server.once('listening',r));
const base='http://127.0.0.1:'+server.address().port;
const call=async(who,path,body,expected=200)=>{const r=await fetch(base+'/api/v1/'+path,{method:body?'POST':'GET',headers:{'content-type':'application/json','x-test-person':who},...(body?{body:JSON.stringify(body)}:{})});const value=await r.json();assert.equal(r.status,expected,JSON.stringify(value));return value;};
const command=(who,body,status)=>call(who,'selection-workspace/pool/action',body,status);
const assign=(ids,owner,versions,extra={})=>({action:'assign',ids,owner,versions,...extra});
try{
 const boot=await call('86000','selection-workspace/pool/bootstrap');assert.deepEqual(boot.people.map(p=>p.id),['86000','86001','86002']);
 await command('86001',assign(['assignment-test-1'],'86002',{'assignment-test-1':1}),403);
 await command('86000',assign(['assignment-test-1'],'86006',{'assignment-test-1':1}),400);
 await command('86000',assign(['assignment-test-1'],'86001',{'assignment-test-1':1}));
 await command('86000',assign(['assignment-test-1'],'86001',{'assignment-test-1':1}));
 let work=(await call('86001','work-home')).items.find(w=>w.relatedObjectId==='assignment-test-1');
 assert.equal(work.id,'selection-research:assignment-test-1');assert.equal(work.responsiblePersonId,'86001');assert.equal(work.metadata.businessDriven,true);
 assert.match(work.metadata.url,/id=assignment-test-1$/);
 assert.equal((await call('86001','work-home/notices')).items.length,1,'retry must not duplicate notices');
 assert.equal((await call('86002','work-home/notices')).items.length,0);
 assert(!(await call('86002','work-home?scope=all')).items.some(w=>w.id===work.id),'unrelated employee cannot read assigned private business task');
 await command('86000',assign(['assignment-test-1'],'86002',{'assignment-test-1':1},{confirmReassignment:true}),409);
 await command('86000',assign(['assignment-test-1'],'86002',{'assignment-test-1':2}),409);
 await command('86000',assign(['assignment-test-1'],'86002',{'assignment-test-1':2},{confirmReassignment:true}));
 assert.equal((await call('86001','work-home/notices')).items[0].url,null,'former owner gets no private deep link');
 assert(!(await call('86001','selection-workspace/pool/records?scope=mine')).items.some(r=>r.id==='assignment-test-1'));
 // Batch is atomic and every item has one canonical task.
 await command('86000',assign(['assignment-test-2','assignment-test-3'],'86001',{'assignment-test-2':1,'assignment-test-3':1}));
 await command('86000',assign(['assignment-test-4','assignment-test-3'],'86002',{'assignment-test-4':1,'assignment-test-3':1},{confirmReassignment:true}),409);
 assert.equal((await f.pool.query("SELECT owner_person_id FROM product_opportunities WHERE id='assignment-test-4'")).rows[0].owner_person_id,null);
 // Concurrent incompatible assignments: exactly one succeeds.
 const results=await Promise.all(['86001','86002'].map(owner=>fetch(base+'/api/v1/selection-workspace/pool/action',{method:'POST',headers:{'content-type':'application/json','x-test-person':'86000'},body:JSON.stringify(assign(['assignment-test-4'],owner,{'assignment-test-4':1}))})));
 assert.deepEqual(results.map(r=>r.status).sort(),[200,409]);
 await command('86001',{action:'return',ids:['assignment-test-2']});
 assert.equal((await f.pool.query("SELECT status FROM work_items WHERE id='selection-research:assignment-test-2'")).rows[0].status,'cancelled');
 await command('86001',{action:'claim',ids:['assignment-test-2']});
 assert.equal((await f.pool.query("SELECT count(*) FROM work_items WHERE id='selection-research:assignment-test-2'")).rows[0].count,'1');
 await call('86001','work-home/selection-research%3Aassignment-test-2/complete',{resultSummary:'cannot bypass business completion'},409);
 const record=(await f.pool.query("SELECT * FROM product_opportunities WHERE id='assignment-test-2'")).rows[0];
 record.selection_workspace.status='confirmed';await syncResearchTask(f.pool,record,'86001');
 assert.equal((await f.pool.query("SELECT status FROM work_items WHERE id='selection-research:assignment-test-2'")).rows[0].status,'pending');
 record.selection_workspace.erpResult={stage:'item_created'};await syncResearchTask(f.pool,record,'86001');await syncResearchTask(f.pool,record,'86001');
 assert.equal((await f.pool.query("SELECT status FROM work_items WHERE id='selection-research:assignment-test-2'")).rows[0].status,'completed');
 assert.equal((await f.pool.query("SELECT count(*) FROM selection_workspace_events WHERE selection_id='assignment-test-1' AND action='pool-assign'")).rows[0].count,'2');
 await f.pool.query("UPDATE work_items SET status='in_progress' WHERE id='selection-research:assignment-test-3'");
 const active=(await f.pool.query("SELECT * FROM product_opportunities WHERE id='assignment-test-3'")).rows[0];await syncResearchTask(f.pool,active,'86001');
 assert.equal((await f.pool.query("SELECT status FROM work_items WHERE id='selection-research:assignment-test-3'")).rows[0].status,'in_progress');
 await recordSelectionWork(f.pool,record,'erp-result',{detail:{status:'completed'}});await recordSelectionWork(f.pool,record,'erp-result',{detail:{status:'completed'}});
 const evidence=(await f.pool.query("SELECT * FROM work_evidence WHERE related_object_id='assignment-test-2' AND action_code='erp-result'")).rows;
 assert.equal(evidence.length,1);assert.equal(evidence[0].work_item_id,'selection-research:assignment-test-2');assert.equal(evidence[0].payload.actorKind,'system');
 await command('86000',assign(['assignment-test-5'],'86001',{'assignment-test-5':1},{taskOptions:{note:'核对包装',priority:'high',dueAt:'2027-01-01T00:00:00Z'}}));
 const optional=(await f.pool.query("SELECT priority,description,due_at FROM work_items WHERE id='selection-research:assignment-test-5'")).rows[0];assert.equal(optional.priority,'high');assert.equal(optional.description,'核对包装');assert(optional.due_at);
 const jobId=crypto.randomUUID(),lease=crypto.randomUUID();
 await f.pool.query("INSERT INTO selection_erp_jobs(id,selection_id,selection_version,payload,status,lease_token) VALUES($1,'assignment-test-5',2,$2,'processing',$3)",[jobId,{testOnly:false,data:{item_code:'TEST-ONLY-005'}},lease]);
 const receipt=()=>fetch(base+'/api/v1/selection-workspace/connector/jobs/'+jobId+'/result',{method:'POST',headers:{'content-type':'application/json','x-aione-connector-token':connectorToken},body:JSON.stringify({status:'succeeded',leaseToken:lease,result:{stage:'item_created',selectionId:'assignment-test-5',itemCode:'TEST-ONLY-005'}})});
 assert.equal((await receipt()).status,200);assert.equal((await receipt()).status,409);
 const completed=(await call('86001','work-home')).items.find(w=>w.relatedObjectId==='assignment-test-5');assert.equal(completed.status,'completed');
 const completedEvidence=(await f.pool.query("SELECT * FROM work_evidence WHERE related_object_id='assignment-test-5' AND action_code='erp-result'")).rows;assert.equal(completedEvidence.length,1);assert.equal(completedEvidence[0].work_item_id,completed.id);assert.equal(completedEvidence[0].person_id,null);
 await call('86001','selection-workspace/batch',{action:'archive',items:[{id:'assignment-test-3',version:2}]});
 assert.equal((await f.pool.query("SELECT status FROM work_items WHERE id='selection-research:assignment-test-3'")).rows[0].status,'cancelled');
 assert.equal((await call('86001','work-home/notices')).items[0].url,null);
 await call('86001','selection-workspace/batch',{action:'restore',items:[{id:'assignment-test-3',version:3}]});
 assert.equal((await f.pool.query("SELECT status FROM work_items WHERE id='selection-research:assignment-test-3'")).rows[0].status,'pending');
 // Missing task storage must roll back ownership and event writes, never report success.
 await f.pool.query('ALTER TABLE work_items RENAME TO test_unavailable_work_items');
 try{await command('86000',assign(['assignment-test-6'],'86001',{'assignment-test-6':1}),503);}
 finally{await f.pool.query('ALTER TABLE test_unavailable_work_items RENAME TO work_items');}
 assert.equal((await f.pool.query("SELECT owner_person_id FROM product_opportunities WHERE id='assignment-test-6'")).rows[0].owner_person_id,null);
 assert.equal((await f.pool.query("SELECT count(*) FROM selection_workspace_events WHERE selection_id='assignment-test-6'")).rows[0].count,'0');
 console.log('PASS isolated PostgreSQL + HTTP: single/batch assignment, permissions, duplicate/concurrency/rollback, work-home visibility/notices, reassign/return/reclaim, business-only completion; no ERP writes.');
}finally{server.closeAllConnections();await new Promise(r=>server.close(r));await f.close();}
