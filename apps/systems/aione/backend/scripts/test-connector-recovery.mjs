import assert from 'node:assert/strict';
import express from 'express';
import {mkdtemp,readFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {connectorAudit} from '../src/services/connector-audit.js';
import {createSelectionWorkspaceRouter} from '../src/routes/selection-workspace.js';
import {recordConnectorEvent} from './connector-observability.mjs';
const statements=[];
let healthWrites=false,health=null;
const query=async(sql,params)=>{
  if(healthWrites && sql.startsWith('SELECT value FROM selection_workspace_config')) {
    assert.equal(params[0],'connector-health');return {rows:health?[{value:health}]:[]};
  }
  if(healthWrites && sql.startsWith('INSERT INTO selection_workspace_config')) {
    assert.equal(params[0],'connector-health');health=JSON.parse(params[1]);return {rows:[]};
  }
  statements.push(sql);
  assert(!/\b(UPDATE|DELETE|INSERT|FOR UPDATE)\b/i.test(sql),'audit must not mutate or claim');
  if(sql.includes('SELECT key,value'))return {rows:[{key:'connection',value:{lastSeen:'2026-01-01'}},{key:'erp',value:{version:'v1',receivedAt:'2026-01-01',rules:{secret:'not returned'}}}]};
  if(sql.includes('count(*)'))return {rows:[{status:'queued',count:1}]};
  if(sql.includes('SELECT j.*'))return {rows:[{id:'one',status:'queued',lease_token:'private-lease',attempts:0,payload:{data:{item_code:'fixture'}}}]};
  return {rows:[]};
};
let releases=0;
const pool={query,connect:async()=>({query,release(){releases++;}})};
const app=express();app.use(express.json());app.use(createSelectionWorkspaceRouter(pool,{connectorToken:'isolated-token'}));
app.use((error,_req,res,_next)=>res.status(error.statusCode || 500).json({error:error.message}));
const server=app.listen(0,'127.0.0.1');await new Promise(r=>server.once('listening',r));
const url='http://127.0.0.1:'+server.address().port+'/connector/audit';
try {
  for(const headers of [{},{'x-aione-connector-token':'wrong'}])assert.equal((await fetch(url,{headers})).status,401);
  assert.equal(statements.length,0,'unauthorized inspection must not query DB');
  const response=await fetch(url,{headers:{'x-aione-connector-token':'isolated-token'}});
  assert.equal(response.status,200);assert.equal(response.headers.get('cache-control'),'no-store');
  const audit=await response.json();
  assert.equal(audit.snapshot.version,'v1');assert(!audit.snapshot.rules);
  assert.equal(audit.queues.jobs.rows[0].lease_token,undefined);
  assert.equal(audit.queues.jobs.rows[0].status,'queued');
  assert.equal(audit.queues.jobs.truncated,false);
  assert.equal(statements[0],'BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY');
  assert.equal(statements.at(-1),'COMMIT');assert.equal(releases,1);
  const calls=[];
  await assert.rejects(()=>connectorAudit({connect:async()=>({query:async sql=>{calls.push(sql);if(sql.startsWith('SELECT'))throw Error('database failure');return {rows:[]};},release(){calls.push('release');}})}),/database failure/);
  assert.deepEqual(calls.slice(-2),['ROLLBACK','release']);
  healthWrites=true;
  const postHealth=state=>fetch(url.replace('/audit','/health'),{method:'POST',headers:{'content-type':'application/json','x-aione-connector-token':'isolated-token'},body:JSON.stringify({state,message:'must not persist request text'})});
  assert.equal((await postHealth('invalid')).status,400);
  assert.equal((await postHealth('succeeded')).status,200);
  const success=health.lastSuccessAt;
  assert.equal((await postHealth('failed')).status,200);
  assert.equal(health.lastSuccessAt,success);assert.equal(health.consecutiveFailures,1);assert.equal(health.message,undefined);
  assert.equal((await postHealth('started')).status,200);assert.equal(health.lastSuccessAt,success);
  assert.equal((await postHealth('succeeded')).status,200);assert.equal(health.consecutiveFailures,0);
} finally {await new Promise(r=>server.close(r));}
const dir=await mkdtemp(join(tmpdir(),'connector-recovery-'));
try {
  await recordConnectorEvent(dir,{type:'cycle',state:'succeeded',lastSuccessAt:'now'});
  await recordConnectorEvent(dir,{type:'cycle',state:'failed',lastSuccessAt:'now',error:'connector_cycle_failed'});
  const status=JSON.parse(await readFile(join(dir,'status.json'),'utf8'));
  assert.equal(status.state,'failed');assert.equal(status.lastSuccessAt,'now');
  const lines=(await readFile(join(dir,status.at.slice(0,10)+'.jsonl'),'utf8')).trim().split('\n');
  assert.equal(lines.length,2);assert.equal(JSON.parse(lines[0]).state,'succeeded');
}finally{await rm(dir,{recursive:true});}
console.log('PASS connector recovery: authorized read-only queue audit, lease redaction, rollback, durable health and append-only cycle history');
