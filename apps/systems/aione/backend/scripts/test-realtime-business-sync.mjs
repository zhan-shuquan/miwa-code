import assert from 'node:assert/strict';
import pg from 'pg';
import {businessSyncHub,publishBusinessSync} from '../src/services/realtime-business-sync.js';
const name='test_realtime_transport_'+crypto.randomUUID();
const pool=new pg.Pool({connectionString:'postgres://aione_test:isolated-local-test-only@127.0.0.1:15432/aione_activation_test',application_name:name});
let stops=[];
const delay=ms=>new Promise(r=>setTimeout(r,ms));
async function until(fn){for(let i=0;i<100;i++){if(fn())return;await delay(10);}assert.fail('transport condition timed out');}
try{
  const events=[],failed=[];
  const hub=businessSyncHub(pool);
  stops=await Promise.all([0,1,2].map(i=>hub.subscribe({event:e=>events.push({i,e}),failed:()=>failed.push(i)})));
  const c=await pool.connect();
  try{
    await c.query('BEGIN');await publishBusinessSync(c,{topic:'discovery.claim',id:name});await delay(50);assert.equal(events.length,0);
    await c.query('ROLLBACK');await delay(50);assert.equal(events.length,0);
    await c.query('BEGIN');await publishBusinessSync(c,{topic:'discovery.claim',id:name});await c.query('COMMIT');
    await until(()=>events.length===3);assert.deepEqual(events.map(e=>e.i),[0,1,2]);
  }finally{c.release();}
  // Kill only this test's dedicated LISTEN connection, never any application connection.
  const {rows}=await pool.query("SELECT pid FROM pg_stat_activity WHERE application_name=$1 AND query='LISTEN aione_business_sync' AND pid<>pg_backend_pid()",[name]);
  assert.equal(rows.length,1);await pool.query('SELECT pg_terminate_backend($1)',[rows[0].pid]);await until(()=>failed.length===3);
  stops.forEach(s=>s());stops=[];
  let recovered=false;stops.push(await hub.subscribe({event:()=>{recovered=true;},failed:()=>assert.fail('recovered listener failed')}));
  await publishBusinessSync(pool,{topic:'discovery.claim',id:name});await until(()=>recovered);
  console.log('PASS concurrent subscribe ready barrier; no uncommitted/rollback notification; fanout; listener failure and recovery');
}finally{stops.forEach(s=>s());await pool.end();}
