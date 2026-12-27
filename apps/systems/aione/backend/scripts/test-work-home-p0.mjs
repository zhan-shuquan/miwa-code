import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {workHomeFixture} from './work-home-p0-fixture.mjs';
import {createWorkHomeV11Service} from '../../js/services/work-home-v11-service.mjs';
const f=await workHomeFixture();let checks=0;
async function api(path,{body,method,actor='86000',status=200}={}){const r=await fetch(f.base+'/api/v1'+path,{method:method||(body?'POST':'GET'),headers:{'content-type':'application/json','x-test-person':actor},...(body?{body:JSON.stringify(body)}:{})});const data=await r.json();assert.equal(r.status,status,JSON.stringify(data));checks++;return data;}
const key=()=>randomUUID();
try{
  const create={content:'[非业务验收] AIONE系统建设\n原文完整内容',homeId:'business-home',requestId:key()};
  const created=await api('/work-home',{body:create,status:201});const id=created.workItem.id,base='/work-home/'+id;
  assert.equal((await api('/work-home',{body:create,status:201})).workItem.id,id);
  await api('/work-home',{body:{...create,content:'不同工作'},status:409});
  assert.equal(created.workItem.ownerPersonId,'86000');assert.equal(created.workItem.metadata.visibility,'private');
  await api(base+'/execution',{actor:'86001',status:403});
  await api('/work-items/'+id,{actor:'86001',status:403});
  assert(!(await api('/work-items',{actor:'86001'})).items.some(x=>x.id===id));
  await api('/work-items/'+id,{method:'PATCH',body:{title:'非法覆盖'},actor:'86001',status:403});
  const start={requestId:key(),recordVersion:1};await api(base+'/start',{body:start});await api(base+'/start',{body:start});
  let detail=await api(base+'/execution');
  const plan={steps:[{id:'step-a',parentId:null,text:'整理方案',done:false},{id:'step-b',parentId:'step-a',text:'保存讨论成果',done:false}],currentStepId:'step-b',nextAction:'继续验证',recordVersion:detail.workItem.recordVersion,requestId:key()};
  await api(base+'/plan',{method:'PATCH',body:plan});await api(base+'/plan',{method:'PATCH',body:plan});
  await api(base+'/plan',{method:'PATCH',body:{...plan,requestId:key(),nextAction:'旧设备覆盖'},status:409});
  detail=await api(base+'/execution');assert.equal(detail.workItem.metadata.nextAction,'继续验证');
  const recovery={...plan,recordVersion:detail.workItem.recordVersion,requestId:key(),resume:{paused:true,pauseNote:'隔离验收：电脑继续',drafts:{'step-b':'手机暂存\\n原文'}}};
  await api(base+'/plan',{method:'PATCH',body:recovery});
  await api(base+'/plan',{method:'PATCH',body:recovery});
  detail=await api(base+'/execution');
  assert.deepEqual(detail.workItem.metadata.resume,recovery.resume);
  await api(base+'/plan',{method:'PATCH',body:{...recovery,requestId:key(),recordVersion:detail.workItem.recordVersion,resume:{paused:false,drafts:{missing:'禁止无效关联'}}},status:400});
  detail=await api(base+'/execution');
  const text='GPT完整成果\n第二段<内容>&\n'.repeat(600),note={summary:text,title:'完整讨论原文',stepId:'step-b',recordVersion:detail.workItem.recordVersion,requestId:key()};
  await api(base+'/evidence',{body:note,status:201});await api(base+'/evidence',{body:note,status:201});
  detail=await api(base+'/execution');assert.equal(detail.evidence.filter(x=>x.summary===text).length,1);assert.equal(detail.evidence.find(x=>x.summary===text).personId,'86000');
  await api(base+'/evidence',{body:{summary:'超'.repeat(400000),requestId:key()},status:413});
  const link={evidenceUri:'https://drive.google.com/file/d/P0_SYNTHETIC_FILE_ID/view',title:'隔离链接样例（不代表真实文件）',recordVersion:detail.workItem.recordVersion,requestId:key()};
  const link1=await api(base+'/evidence',{body:link,status:201});const link2=await api(base+'/evidence',{body:{...link,evidenceUri:'https://drive.google.com/open?id=P0_SYNTHETIC_FILE_ID',requestId:key()},status:201});assert.equal(link1.evidence.id,link2.evidence.id);
  await api(base+'/evidence',{body:{summary:'x',evidenceUri:'javascript:alert(1)'},status:400});
  await api('/work-evidence?workItemId='+id,{actor:'86001'}).then(d=>assert.equal(d.items.length,0));
  await api('/work-evidence',{actor:'86001',body:{workItemId:id,evidenceType:'note',personId:'86000'},status:403});
  await api(base+'/complete',{body:{resultSummary:'不应完成',requestId:key()},status:409});
  detail=await api(base+'/execution');
  await api(base+'/plan',{method:'PATCH',body:{...plan,steps:plan.steps.map(s=>({...s,done:true})),recordVersion:detail.workItem.recordVersion,requestId:key()}});
  detail=await api(base+'/execution');
  const completion={resultSummary:'[非业务验收] 已验证闭环，不是实际经营成果',recordVersion:detail.workItem.recordVersion,requestId:key()};
  await api(base+'/complete',{body:completion});await api(base+'/complete',{body:completion});
  detail=await api(base+'/execution');assert.equal(detail.workItem.status,'completed');assert.equal(detail.results.length,1);assert.equal(detail.results[0].metadata.homeId,'business-home');assert(detail.workItem.completedAt);
  // Concurrent requests with the same key produce one record; different keys and
  // the same old version produce exactly one winner, never last-writer-wins.
  const second=await api('/work-home',{body:{...create,content:'[非业务验收] 乐天新品上架',homeId:'product-home',requestId:key()},status:201});const b='/work-home/'+second.workItem.id;
  const request={summary:'并发记录',requestId:key(),recordVersion:1};
  await Promise.all([api(b+'/evidence',{body:request,status:201}),api(b+'/evidence',{body:request,status:201})]);
  const d=await api(b+'/execution');assert.equal(d.evidence.length,1);
  const races=await Promise.all([1,2].map(n=>fetch(f.base+'/api/v1'+b+'/plan',{method:'PATCH',headers:{'content-type':'application/json','x-test-person':'86000'},body:JSON.stringify({steps:[],currentStepId:null,nextAction:'设备'+n,recordVersion:d.workItem.recordVersion,requestId:key()})})));
  assert.deepEqual(races.map(r=>r.status).sort(),[200,409]);
  // Persist an older unfinished work; today's reads must not discard it.
  await f.pool.query("UPDATE public.work_items SET created_at=now()-interval '2 days' WHERE id=$1",[second.workItem.id]);
  assert((await api('/work-home')).items.some(x=>x.id===second.workItem.id));
  const before=(await f.pool.query('SELECT count(*)::int n FROM public.work_evidence WHERE work_item_id=$1',[id])).rows[0].n;
  await api(base+'/evidence',{body:{summary:'结束后不能追加'},status:409});
  assert.equal((await f.pool.query('SELECT count(*)::int n FROM public.work_evidence WHERE work_item_id=$1',[id])).rows[0].n,before);
  // Inherit existing associations without creating any project/product master.
  await f.pool.query(`UPDATE public.work_items SET metadata='{"projectId":"synthetic-project","projectName":"隔离项目","homeId":"product-home"}' WHERE id='w1'`);
  const inherited=await api('/work-home',{body:{content:'[非业务验收] 继承已有对象',sourceWorkId:'w1',requestId:key()},status:201});
  assert.equal(inherited.workItem.metadata.projectId,'synthetic-project');assert.equal(inherited.workItem.relatedObjectId,'p1');
  const current=(await api(b+'/execution')).workItem;
  await api(b+'/plan',{method:'PATCH',body:{steps:[],sourceWorkId:'w1',recordVersion:current.recordVersion,requestId:key()}});
  assert.equal((await api(b+'/execution')).workItem.relatedObjectId,'p1');
  await api(b+'/plan',{method:'PATCH',body:{steps:[{id:'a',parentId:'b',text:'a',done:false},{id:'b',parentId:'a',text:'b',done:false}],recordVersion:(await api(b+'/execution')).workItem.recordVersion,requestId:key()},status:400});
  await f.pool.query(`INSERT INTO public.work_evidence(id,work_item_id,person_id,evidence_type,summary) SELECT 'p0-page-'||n,$1,'86000','execution_note','隔离分页记录'||n FROM generate_series(1,105) n`,[second.workItem.id]);
  const paged=await api(b+'/execution');assert.equal(paged.evidence.length,100);assert.equal(paged.evidenceNextOffset,100);
  const rest=await api(b+'/evidence?offset=100');assert(rest.items.length>=5);assert.equal(rest.nextOffset,null);
  await api(b+'/evidence?offset=100',{actor:'86001',status:403});
  // Existing assigned-work submit / verifier approval remains intact.
  await f.pool.query(`INSERT INTO public.work_items(id,title,work_type,status,owner_person_id,responsible_person_id,created_by_person_id,verifier_person_id) VALUES('p0-review','隔离委派工作','manual','in_progress','86001','86001','86000','86000')`);
  const submit=await api('/work-home/p0-review/complete',{actor:'86001',body:{resultSummary:'隔离执行成果',recordVersion:1,requestId:key()}});assert.equal(submit.completionState,'waiting');
  const approval={recordVersion:submit.workItem.recordVersion,requestId:key()};await api('/work-home/p0-review/approve',{actor:'86001',body:approval,status:403});
  await api('/work-home/p0-review/approve',{body:approval});await api('/work-home/p0-review/approve',{body:approval});
  assert.equal((await api('/work-home/p0-review/execution')).workItem.status,'completed');
  // Two independent clients use the same real isolated database, never localStorage.
  const device=()=>createWorkHomeV11Service(async(path,options={})=>{
    const r=await fetch(f.base+path,{...options,headers:{'content-type':'application/json','x-test-person':'86000'}});
    const data=await r.json();
    if(!r.ok)throw Object.assign(new Error(data.message||data.error),{status:r.status});
    return data;
  });
  const phone=device(),desktop=device();
  const fresh=await phone.create({content:'[非业务验收] V1.1设备同步',homeId:'business-home',requestId:key()});
  const vId=fresh.workItem.id;
  await phone.start(vId,fresh.workItem.recordVersion,key());
  let currentV=(await phone.detail(vId)).workItem;
  const step={id:'v11-step',text:'隔离工作',parentId:null,done:false};
  const recoveryV={steps:[step],currentStepId:step.id,nextAction:'保存原文',resume:{paused:true,pauseNote:'电脑继续',drafts:{[step.id]:'手机草稿'}}};
  await phone.savePlan(vId,recoveryV,currentV.recordVersion,key());
  currentV=(await desktop.detail(vId)).workItem;
  assert.deepEqual(currentV.metadata.resume,recoveryV.resume);
  const record={summary:'电脑保存的完整工作记录\\n第二段',title:'隔离验收',stepId:step.id};
  await desktop.saveEvidence(vId,record,currentV.recordVersion,key());
  const onPhone=await phone.detail(vId);
  assert(onPhone.evidence.some(e=>e.summary===record.summary));
  await assert.rejects(()=>phone.savePlan(vId,recoveryV,currentV.recordVersion,key()),e=>e.status===409);
  await phone.savePlan(vId,{...recoveryV,steps:[{...step,done:true}],resume:{paused:false,pauseNote:'',drafts:{}}},onPhone.workItem.recordVersion,key());
  currentV=(await desktop.detail(vId)).workItem;
  await desktop.complete(vId,{resultSummary:'[非业务验收] 两设备闭环'},currentV.recordVersion,key());
  assert.equal((await phone.detail(vId)).workItem.status,'completed');
  console.log(JSON.stringify({passed:true,apiAssertions:checks,concurrency:'row locking + version conflict verified',database:'isolated local PostgreSQL',production:false,physicalMobile:false}));
}finally{await f.close();}
