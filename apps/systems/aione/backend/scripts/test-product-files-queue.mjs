import assert from 'node:assert/strict';
import pg from 'pg';
import express from 'express';
import {readFile} from 'node:fs/promises';
import {randomUUID,createHash} from 'node:crypto';
import {requestProductFiles} from '../src/services/selection-product-files.js';
import {createSelectionERPCommands} from '../src/routes/selection-erp-commands.js';
// Fixed isolated endpoint. Production DATABASE_URL is intentionally ignored.
const testPort=process.env.AIONE_ISOLATED_TEST_PORT==='15432'?15432:55432;
const c=new pg.Client({connectionString:`postgres://aione_test:isolated-local-test-only@127.0.0.1:${testPort}/aione_selection`});
await c.connect();
let server;
try {
  await c.query('BEGIN');
  await c.query(await readFile(new URL('../../../../../data-code/migrations/0205_selection_product_files.sql',import.meta.url),'utf8'));
  for(const table of ['selection_erp_commands','product_opportunities','selection_workspace_assets','selection_workspace_events'])
    await c.query(`CREATE TEMP TABLE ${table} (LIKE public.${table} INCLUDING ALL) ON COMMIT DROP`);
  const record={id:'isolated:'+randomUUID(),selection_no:'qat261127999',owner_person_id:'86991',selection_workspace:{status:'confirmed',formalNumber:{code:'qat999'},data:{item_code:'qat999',skus:[]}}};
  await c.query("INSERT INTO product_opportunities(id,source_platform,title,owner_person_id,selection_no,selection_workspace) VALUES($1,'manual','isolated fixture','86991',$2,$3)",[record.id,record.selection_no,JSON.stringify(record.selection_workspace)]);
  const bytes=Buffer.from('isolated product bytes'),asset=randomUUID(),market=randomUUID(),auxiliary=randomUUID();
  for(const id of [asset,market,auxiliary])await c.query('INSERT INTO selection_workspace_assets(id,selection_id,filename,content_type,bytes,sha256,position) VALUES($1,$2,\'fixture.jpg\',\'image/jpeg\',$3,$4,0)',[id,record.id,bytes,createHash('sha256').update(id).digest('hex')]);
  record.selection_workspace.researchAssetIds=[market];
  record.selection_workspace.auxiliaryAssetIds=[auxiliary];
  const a=await requestProductFiles(c,record,'86991');
  const b=await requestProductFiles(c,record,'86991');
  assert.equal(a.id,b.id);
  assert.equal(await requestProductFiles(c,{...record,selection_workspace:{...record.selection_workspace,status:'draft'}},'86991'),null);
  const app=express();app.use(express.json());
  app.use(createSelectionERPCommands({pool:c,tx:fn=>fn(c),integration:(req,res,next)=>req.headers['x-test-connector']==='isolated'?next():res.sendStatus(401)}));
  app.use((e,_req,res,_next)=>res.status(e.statusCode||500).json({error:e.message}));
  server=await new Promise(resolve=>{const s=app.listen(0,'127.0.0.1',()=>resolve(s));});
  const base='http://127.0.0.1:'+server.address().port;
  const call=(path,body,auth=true)=>fetch(base+path,{method:body===undefined?'GET':'POST',headers:{'content-type':'application/json',...(auth?{'x-test-connector':'isolated'}:{})},...(body===undefined?{}:{body:JSON.stringify(body)})});
  assert.equal((await call('/claim',{},false)).status,401);
  const claimed=await (await call('/claim',{})).json();assert.equal(claimed.jobs.length,1);
  let job=claimed.jobs[0];assert.equal(job.payload.assets.length,2);
  assert.equal(job.payload.assets.find(a=>a.id===auxiliary).role,'auxiliary');
  assert.equal((await call('/'+job.id+'/assets/'+market)).status,404);
  assert.equal((await call('/'+job.id+'/assets/'+asset)).status,200);
  assert.equal((await call('/'+job.id+'/heartbeat',{leaseToken:randomUUID()})).status,409);
  assert.equal((await call('/'+job.id+'/heartbeat',{leaseToken:job.lease_token})).status,200);
  for(let attempt=0;attempt<6;attempt++) {
    assert.equal((await call('/'+job.id+'/result',{status:'failed',leaseToken:job.lease_token,result:{retryable:true,message:'EBUSY: workbook is open'}})).status,200);
    const retry=await (await call('/claim',{})).json();
    assert.equal(retry.jobs.length,1);assert.equal(retry.jobs[0].id,job.id);
    assert.notEqual(retry.jobs[0].lease_token,job.lease_token);job=retry.jobs[0];
  }
  // A repaired directory may recover only the current matching file job.
  const failDirectory=async()=>call('/'+job.id+'/result',{status:'failed',leaseToken:job.lease_token,result:{message:'请管理员配置该正式货号前缀的商品目录'}});
  await failDirectory();
  assert.equal((await (await call('/claim',{directoryReadyPrefixes:['other']})).json()).jobs.length,0);
  // Compare against actual persisted workspace; research assets excluded.
  await c.query('UPDATE product_opportunities SET selection_workspace=$2 WHERE id=$1',[record.id,JSON.stringify(record.selection_workspace)]);
  let fixed=(await (await call('/claim',{directoryReadyPrefixes:['qat']})).json()).jobs;
  assert.equal(fixed.length,1);assert.equal(fixed[0].id,job.id);job=fixed[0];
  await failDirectory();
  await c.query("UPDATE product_opportunities SET selection_workspace=jsonb_set(selection_workspace,'{data,item_name}','\"changed\"'::jsonb) WHERE id=$1",[record.id]);
  assert.equal((await (await call('/claim',{directoryReadyPrefixes:['qat']})).json()).jobs.length,0);
  await c.query('UPDATE product_opportunities SET selection_workspace=$2 WHERE id=$1',[record.id,JSON.stringify(record.selection_workspace)]);
  // Owner, SKU mappings, attachment purposes and bytes must remain identical.
  for(const patch of [
    {...record.selection_workspace, status:'submitted'},
    {...record.selection_workspace, erpResult:{skus:[{name:'changed'}]}},
    {...record.selection_workspace, auxiliaryAssetIds:[]},
  ]) {
    await c.query('UPDATE product_opportunities SET selection_workspace=$2 WHERE id=$1',[record.id,JSON.stringify(patch)]);
    assert.equal((await (await call('/claim',{directoryReadyPrefixes:['qat']})).json()).jobs.length,0);
  }
  await c.query('UPDATE product_opportunities SET selection_workspace=$2,owner_person_id=$3 WHERE id=$1',[record.id,JSON.stringify(record.selection_workspace),'changed-owner']);
  assert.equal((await (await call('/claim',{directoryReadyPrefixes:['qat']})).json()).jobs.length,0);
  await c.query('UPDATE product_opportunities SET owner_person_id=$2 WHERE id=$1',[record.id,record.owner_person_id]);
  fixed=(await (await call('/claim',{directoryReadyPrefixes:['qat']})).json()).jobs;
  assert.equal(fixed.length,1);job=fixed[0];
  const receipt={status:'succeeded',leaseToken:job.lease_token,result:{state:'saved',code:'qat999',selectionId:record.id,wps:'unverified',googleDrive:'unverified',erpVerified:true,folder:'fixture',files:[{name:'aione-manifest.json',sha256:'a'.repeat(64)}]}};
  assert.equal((await call('/'+job.id+'/result',receipt)).status,200);
  assert.equal((await call('/'+job.id+'/result',receipt)).status,409);
  assert.equal((await (await call('/claim',{directoryReadyPrefixes:['qat']})).json()).jobs.length,0);
  const saved=(await c.query('SELECT selection_workspace FROM product_opportunities WHERE id=$1',[record.id])).rows[0];
  assert.equal(saved.selection_workspace.fileSync.state,'saved');
  assert.equal(saved.selection_workspace.status,'confirmed');
  assert.equal((await call('/cloud-status/pending',undefined,false)).status,401);
  const pending=await(await call('/cloud-status/pending')).json();assert.equal(pending.jobs.length,1);
  const cloud={receiptId:randomUUID(),generation:pending.jobs[0].generation,checkedAt:new Date().toISOString(),wps:{state:'manual_required'},googleDrive:{state:'verified',method:'rclone-md5-manifest',fileCount:2,manifestSha256:'a'.repeat(64)}};
  assert.equal((await call('/cloud-status/'+job.id,{...cloud,wps:{state:'verified'}})).status,400);
  assert.equal((await call('/cloud-status/'+job.id,{...cloud,generation:'old'})).status,409);
  assert.equal((await call('/cloud-status/'+job.id,cloud,false)).status,401);
  assert.equal((await call('/cloud-status/'+job.id,cloud)).status,200);
  assert.equal((await call('/cloud-status/'+job.id,cloud)).status,200);
  assert.equal((await c.query("SELECT count(*)::int AS n FROM selection_workspace_events WHERE action='cloud-files-verification'")).rows[0].n,1);
  assert.equal((await(await call('/cloud-status/pending')).json()).jobs.length,0);
  const latestState=(await c.query('SELECT selection_workspace FROM product_opportunities WHERE id=$1',[record.id])).rows[0].selection_workspace;
  assert.equal(latestState.fileSync.cloudStatus.googleDrive.state,'verified');assert.equal(latestState.status,'confirmed');
  const newer={...record,selection_workspace:{...record.selection_workspace,data:{...record.selection_workspace.data,item_name:'new version'}}};
  const nextJob=await requestProductFiles(c,newer,'86991');
  // All fixtures share one transaction, so now() is constant. Model the later
  // production transaction explicitly rather than relying on random UUID order.
  await c.query("UPDATE selection_erp_commands SET created_at=created_at+interval '1 second' WHERE id=$1",[nextJob.id]);
  assert.equal((await call('/cloud-status/'+job.id,cloud)).status,409);
  assert.equal((await c.query("SELECT selection_workspace->'fileSync'->'cloudStatus' AS v FROM product_opportunities WHERE id=$1",[record.id])).rows[0].v,null);
  console.log('PASS cloud receipt auth, generation protection, WPS honesty, persistence, audit idempotency and new-generation invalidation');
  console.log('PASS: isolated transaction, unique command, draft exclusion, connector auth, attachment isolation, lease renewal, lock retries beyond five attempts, result idempotency, unchanged ERP intake status');
} finally {
  if(server)await new Promise(resolve=>server.close(resolve));
  await c.query('ROLLBACK');await c.end();
}


