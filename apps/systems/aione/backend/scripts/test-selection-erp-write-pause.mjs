import assert from 'node:assert/strict';
import express from 'express';
import {selectionRuntime} from '../src/services/selection-runtime.js';
import {selectionErpWritesEnabled} from '../src/services/selection-erp-write-policy.js';
import {requestFormalNumber} from '../src/services/selection-pool-service.js';
import {requestProductFiles} from '../src/services/selection-product-files.js';
import {requestReportFiles} from '../src/services/selection-report-files.js';
import {createSelectionWorkspaceRouter} from '../src/routes/selection-workspace.js';

const prior = process.env.AIONE_SELECTION_ERP_WRITES_ENABLED;
process.env.AIONE_SELECTION_ERP_WRITES_ENABLED = 'false';
let server;
try {
  const production = {AIONE_SELECTION_RELEASE_MODE:'production', AIONE_EMPLOYEE_AUTH_ENABLED:'true',
    AIONE_SELECTION_WORKSPACE_ENABLED:'true', AIONE_FORMAL_ITEM_INTAKE:'1'};
  assert.equal(selectionRuntime({...production,AIONE_SELECTION_ERP_WRITES_ENABLED:'false'}).allowFinalization,false);
  assert.equal(selectionRuntime(production).allowFinalization,true);
  assert.equal(selectionErpWritesEnabled({}),true);
  let reads = 0;
  const pool = {query:async sql=>{
    assert.match(sql,/^SELECT value FROM selection_workspace_config WHERE key=\$1$/);
    reads++; return {rows:[]};
  },connect:async()=>{throw Error('Paused request must not start a write transaction');}};
  await assert.rejects(requestFormalNumber(pool,{},'86000'),e=>e.status===403);
  assert.equal(await requestProductFiles(pool,{},'86000'),null);
  assert.deepEqual(await requestReportFiles(pool,{},'86000'),[]);
  assert.equal(reads,0);
  const app=express(); app.use(express.json());
  app.use((req,_res,next)=>{if(req.headers['x-test-identity']==='1')req.aioneIdentity={subjectType:'admin',identitySource:'isolated_test',personId:'86000'};next();});
  app.use(createSelectionWorkspaceRouter(pool,{allowTestIdentities:true,connectorToken:'isolated-pause-test'}));
  app.use((e,_q,res,_next)=>res.status(e.status||500).json({error:e.message}));
  server=app.listen(0,'127.0.0.1'); await new Promise(r=>server.once('listening',r));
  const origin='http://127.0.0.1:'+server.address().port;
  for(const path of ['/connector/claim','/connector/commands/claim']) {
    const denied=await fetch(origin+path,{method:'POST',headers:{'content-type':'application/json'},body:'{}'});
    assert.equal(denied.status,401);
    const r=await fetch(origin+path,{method:'POST',headers:{'content-type':'application/json','x-aione-connector-token':'isolated-pause-test'},body:'{"formal":true}'});
    assert.equal(r.status,200); assert.deepEqual(await r.json(),{jobs:[],paused:true});
  }
  for(const action of ['confirm','submit']) {
    const r=await fetch(origin+'/batch',{method:'POST',headers:{'content-type':'application/json','x-test-identity':'1'},body:JSON.stringify({action,items:[{id:'no-record-read',version:1}]})});
    assert.equal(r.status,403);assert.match((await r.json()).error,/尚未开放/);
  }
  assert.equal(reads,2); // Only existing access-scope lookup; no record or queue mutation.
  console.log('PASS ERP pause: confirmation/submission blocked, authenticated claims empty, queues untouched, file/report enqueue suppressed, authorization retained');
} finally {
  if(server)await new Promise(r=>server.close(r));
  if(prior===undefined)delete process.env.AIONE_SELECTION_ERP_WRITES_ENABLED;
  else process.env.AIONE_SELECTION_ERP_WRITES_ENABLED=prior;
}
