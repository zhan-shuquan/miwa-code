import assert from 'node:assert/strict';
import pg from 'pg';import express from 'express';import {once} from 'node:events';import {randomBytes,createHash} from 'node:crypto';
import {realtimeAcceptance} from '../src/http/realtime-acceptance.js';
import {realtimeAcceptancePool,origin,schema,acceptanceSessions} from '../src/services/realtime-acceptance-fixture.js';
const tokens=['86000','86001','86009'].map(personId=>({personId,token:randomBytes(32).toString('base64url')}));
process.env.AIONE_ACCEPTANCE_ONLY='true';process.env.AIONE_REALTIME_ACCEPTANCE_ENABLED='true';
process.env.AIONE_REALTIME_ACCEPTANCE_SESSIONS=JSON.stringify(tokens.map(s=>({personId:s.personId,hash:createHash('sha256').update(s.token).digest('hex'),expiresAt:new Date(Date.now()+3600000).toISOString()})));
assert.throws(()=>acceptanceSessions({AIONE_REALTIME_ACCEPTANCE_SESSIONS:'[]'}));
await assert.rejects(()=>realtimeAcceptancePool({query:async()=>({rows:[{db:'production',role:'production'}]})}));
// This bootstrap is hard-bound to the existing local CI PostgreSQL port.
const admin=new pg.Client({connectionString:'postgres://aione_test:isolated-local-test-only@127.0.0.1:15432/postgres'});await admin.connect();
try{
 if(!(await admin.query("SELECT 1 FROM pg_roles WHERE rolname='aione_selection_candidate'")).rowCount)await admin.query("CREATE ROLE aione_selection_candidate LOGIN PASSWORD 'isolated-local-realtime-only'");
 if(!(await admin.query("SELECT 1 FROM pg_database WHERE datname='aione_selection_candidate'")).rowCount)await admin.query('CREATE DATABASE aione_selection_candidate OWNER aione_selection_candidate');
}finally{await admin.end();}
const provision=new pg.Client({connectionString:'postgres://aione_test:isolated-local-test-only@127.0.0.1:15432/aione_selection_candidate'});await provision.connect();
try{await provision.query('CREATE SCHEMA IF NOT EXISTS test_realtime_pr262; REVOKE ALL ON SCHEMA test_realtime_pr262 FROM PUBLIC; GRANT USAGE,CREATE ON SCHEMA test_realtime_pr262 TO aione_selection_candidate');}finally{await provision.end();}
const pool=new pg.Pool({connectionString:'postgres://aione_selection_candidate:isolated-local-realtime-only@127.0.0.1:15432/aione_selection_candidate',max:3});
let acceptance,server;
try{
 acceptance=await realtimeAcceptance(pool);const app=express();app.use(express.json());app.use('/api/realtime-acceptance',acceptance.router);server=app.listen(0,'127.0.0.1');await once(server,'listening');
 const base='http://127.0.0.1:'+server.address().port+'/api/realtime-acceptance';
 for(const s of tokens){const r=await fetch(base+'/api/v1/auth/session',{headers:{cookie:'__Host-aione-session='+s.token}});assert.equal(r.status,200);assert.equal((await r.json()).identity.personId,s.personId);assert.equal(r.headers.get('x-aione-isolation'),schema);}
 for(const route of ['/api/v1/devices/start','/api/v1/auth/login','/api/v1/selection-candidate/records'])assert.equal((await fetch(base+route,{method:'POST',headers:{origin}})).status,403);
 const headers={cookie:'__Host-aione-session='+tokens[0].token,origin,'x-aione-request':'1','content-type':'application/json'};
 const d=await fetch(base+'/api/v1/discovery/workspace/diagnostics',{headers});const info=await d.json();assert.equal(info.database,'aione_selection_candidate');assert.equal(info.schema,schema);assert.equal(info.pool.max,3);
 const out=await fetch(base+'/api/v1/auth/logout',{method:'POST',headers,body:'{}'});assert.equal(out.status,200);assert.equal((await fetch(base+'/api/v1/auth/session',{headers})).status,401);
 await realtimeAcceptance(pool);assert.equal((await fetch(base+'/api/v1/auth/session',{headers})).status,401,'startup must not restore revoked sessions');
 console.log('PASS real isolated candidate schema, three synthetic sessions, canonical identity, denied ERP/device/login routes, revocation survives startup, max pool 3; no production connection');
}finally{server?.closeAllConnections();server?.close();await pool.end();}
