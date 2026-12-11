import assert from 'node:assert/strict';
import express from 'express';
import {selectionErpPilot,selectionErpRecordAllowed,requireSelectionErpRecord} from '../src/services/selection-erp-write-policy.js';
import {requestFormalNumber} from '../src/services/selection-pool-service.js';
import {requestProductFiles} from '../src/services/selection-product-files.js';
import {requestReportFiles} from '../src/services/selection-report-files.js';
import {createSelectionWorkspaceRouter} from '../src/routes/selection-workspace.js';
const keys=['AIONE_SELECTION_ERP_WRITES_ENABLED','AIONE_SELECTION_ERP_PILOT'];
const before=Object.fromEntries(keys.map(k=>[k,process.env[k]]));
let server;
try {
  const selected='selection:first-real';
  process.env.AIONE_SELECTION_ERP_WRITES_ENABLED='true';
  process.env.AIONE_SELECTION_ERP_PILOT=JSON.stringify({personId:'86000',selectionId:selected});
  assert.equal(selectionErpRecordAllowed(selected,'86000'),true);
  assert.equal(selectionErpRecordAllowed(selected,'system:erp-connector'),true);
  for(const [id,actor] of [[selected,'86001'],['selection:other','86000'],[selected,'admin'],[selected,undefined]]) {
    assert.equal(selectionErpRecordAllowed(id,actor),false);
    assert.throws(()=>requireSelectionErpRecord(id,actor),e=>e.status===403);
  }
  assert.throws(()=>selectionErpPilot({AIONE_SELECTION_ERP_PILOT:'broken'}),e=>e.status===503);
  assert.throws(()=>selectionErpPilot({AIONE_SELECTION_ERP_PILOT:'{}'}),e=>e.status===503);
  const noWrites={query:async()=>{throw Error('Unauthorized request accessed database');}};
  await assert.rejects(requestFormalNumber(noWrites,{id:selected},'86001'),e=>e.status===403);
  assert.equal(await requestProductFiles(noWrites,{id:selected},'86001'),null);
  assert.deepEqual(await requestReportFiles(noWrites,{id:'selection:other'},'86000'),[]);
  const seen=[];
  const client={query:async(sql,params=[])=>{
    seen.push({sql,params});
    assert.ok(!/^UPDATE|^INSERT|^DELETE/.test(sql),'No queue mutation on empty pilot claims');
    if(sql.includes('SELECT * FROM selection_erp_jobs')) {
      assert.match(sql,/selection_id=\$2/); assert.equal(params[1],selected);
    }
    if(sql.includes('SELECT * FROM selection_erp_commands')) {
      assert.match(sql,/selection_id=\$1/); assert.equal(params[0],selected);
    }
    assert.ok(!sql.includes("j.status='failed'"),'No historical recovery in pilot');
    return {rows:[],rowCount:0};
  },release(){}};
  const pool={query:async(sql,params)=>{
    // Connector heartbeat is expected; it does not enqueue ERP work.
    if(sql.includes('selection_workspace_config'))return {rows:[]};
    return client.query(sql,params);
  },connect:async()=>client};
  const app=express();app.use(express.json());
  app.use((req,_res,next)=>{const person=req.headers['x-test-person'];if(person)req.aioneIdentity={subjectType:'admin',identitySource:'isolated_test',personId:person};next();});
  app.use(createSelectionWorkspaceRouter(pool,{allowTestIdentities:true,connectorToken:'isolated-pilot-test'}));
  app.use((e,_req,res,_next)=>res.status(e.status||500).json({error:e.message}));
  server=app.listen(0,'127.0.0.1');await new Promise(r=>server.once('listening',r));
  const origin='http://127.0.0.1:'+server.address().port;
  for(const [id,person] of [[selected,'86001'],['selection:other','86000']])for(const action of ['confirm','submit']) {
    const r=await fetch(origin+'/batch',{method:'POST',headers:{'content-type':'application/json','x-test-person':person},body:JSON.stringify({action,items:[{id,version:1}]})});
    assert.equal(r.status,403);assert.match((await r.json()).error,/首笔验收/);
  }
  for(const path of ['/connector/claim','/connector/commands/claim']) {
    const denied=await fetch(origin+path,{method:'POST',headers:{'content-type':'application/json'},body:'{}'});assert.equal(denied.status,401);
    const r=await fetch(origin+path,{method:'POST',headers:{'content-type':'application/json','x-aione-connector-token':'isolated-pilot-test'},body:'{"formal":true}'});
    assert.equal(r.status,200,await r.clone().text());assert.deepEqual((await r.json()).jobs,[]);
  }
  assert.ok(seen.some(x=>x.sql.includes('SELECT * FROM selection_erp_jobs')));
  assert.ok(seen.some(x=>x.sql.includes('SELECT * FROM selection_erp_commands')));
  delete process.env.AIONE_SELECTION_ERP_PILOT;
  assert.equal(selectionErpRecordAllowed('selection:other','86001'),true);
  process.env.AIONE_SELECTION_ERP_WRITES_ENABLED='false';
  assert.equal(selectionErpRecordAllowed(selected,'86000'),false);
  console.log('PASS pilot: actor/record isolation, fail-closed config, both claim filters, no historical recovery, file/report suppression, existing authentication, global pause and normal rollout');
} finally {
  if(server)await new Promise(r=>server.close(r));
  for(const key of keys)if(before[key]===undefined)delete process.env[key];else process.env[key]=before[key];
}
