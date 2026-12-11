import pg from 'pg';import assert from 'node:assert/strict';import {readFile} from 'node:fs/promises';import {randomUUID} from 'node:crypto';
import {createIntakeStore} from '../src/services/content-intake-service.mjs';
import {recordDiscoveryIntake,discoveryMetrics} from '../src/services/discovery-lifecycle.js';
import {sourceIdentity} from '../src/services/selection-intake-contract.js';
const schema='test_discovery_closeout_'+randomUUID().replaceAll('-','');
const p=new pg.Pool({connectionString:'postgres://aione_test:isolated-local-test-only@127.0.0.1:15432/aione_activation_test',options:'-c search_path='+schema});
try{
 assert.equal((await p.query('SELECT current_database() db')).rows[0].db,'aione_activation_test');await p.query('CREATE SCHEMA '+schema);
 await p.query('CREATE TABLE product_opportunities(id text PRIMARY KEY,selection_no text,source_url text,selection_workspace jsonb,archived_at timestamptz,record_version integer default 1,updated_at timestamptz); CREATE TABLE selection_identity_keys(identity_key text PRIMARY KEY,selection_id text)');
 const migrate=async name=>p.query(await readFile(new URL('../../../../../data-code/migrations/'+name,import.meta.url),'utf8'));
 await migrate('0210_product_discovery.sql');
 await p.query('INSERT INTO discovery_records VALUES($1,$2)',['historical',JSON.stringify({id:'historical',createdAt:'2026-12-11T15:00:00Z',sources:[],discoverer:'old',libraryCompletion:{at:'2026-12-12T00:00:00Z'}})]);
 await migrate('0215_discovery_business_closeout.sql');await migrate('0215_discovery_business_closeout.sql');
 const hist=JSON.parse((await p.query("SELECT body FROM discovery_records WHERE id='historical'")).rows[0].body);assert.equal(hist.discoveryNo,'FX261212001');assert.equal(hist.libraryCompletion,null);assert(hist.legacyLibraryCompletion);
 const seqBefore=(await p.query("SELECT last_value FROM discovery_number_counters WHERE day_key='261212'")).rows[0].last_value;await p.query('INSERT INTO discovery_records VALUES($1,$2) ON CONFLICT(id) DO UPDATE SET body=EXCLUDED.body',['historical',JSON.stringify(hist)]);assert.equal((await p.query("SELECT last_value FROM discovery_number_counters WHERE day_key='261212'")).rows[0].last_value,seqBefore);
 const store=createIntakeStore(p),actors=[];
 for(const personId of ['86000','86009'])actors.push(await store.authenticate(await store.issue({personId,displayName:personId,role:'employee'})));
 const [a,b]=actors,cmd=(who,id,action,extra={})=>store.command(who,id,{action,...extra},randomUUID());
 const add=async url=>(await store.intake(a,{url},randomUUID())).results[0].id;
 const id=await add('https://item.rakuten.co.jp/closeout/one');
 const results=await Promise.allSettled([cmd(a,id,'claim'),cmd(b,id,'claim')]);assert.equal(results.filter(x=>x.status==='fulfilled').length,1);
 let r=await store.detail(a,id),owner=r.owner===a.personId?a:b,other=owner===a?b:a;const number=r.discoveryNo;
 await assert.rejects(cmd(other,id,'delete'),/其他人员/);await cmd(owner,id,'unclaim');await cmd(other,id,'claim');
 await cmd(other,id,'candidate',{url:'https://detail.1688.com/offer/990202612128600012345.html'});
 r=await store.detail(a,id);assert.equal(r.finderId,other.personId);assert.equal(r.discoveryNo,number);assert.equal(r.workSessions.length,2);
 const source=sourceIdentity(r.purchaseSource.url),selection='verified-selection';await p.query('INSERT INTO product_opportunities(id,selection_no,source_url,selection_workspace) VALUES($1,$2,$3,$4)',[selection,'zsq261212001',source.url,{pool:{source}}]);await p.query('INSERT INTO selection_identity_keys VALUES($1,$2)',[source.key,selection]);
 const receive=async()=>{const c=await p.connect();try{await c.query('BEGIN');await c.query("SELECT pg_advisory_xact_lock(hashtext('discovery-write'))");await recordDiscoveryIntake(c,{selectionId:selection,row:{source},actor:a.personId,evidence:{filename:'1688-actual-shape.csv',hash:'isolated-fixture'}});await c.query('COMMIT');}finally{c.release();}};
 await receive();r=await store.detail(a,id);assert.equal(r.selectionNo,'zsq261212001');assert.equal(r.discoverer,a.personId);assert.equal(r.finderId,other.personId);assert.equal(r.importedBy,a.personId);assert(r.libraryCompletion);const count=r.events.length;await receive();assert.equal((await store.detail(a,id)).events.length,count);
 const native=await add('https://detail.1688.com/offer/990202612128600012345.html');
 // A shared source may deduplicate to the canonical existing discovery; a second native product tests inherited source without manual confirmation.
 const native2=await add('https://detail.1688.com/offer/990202612128600099999.html');await cmd(a,native2,'claim');r=await store.detail(a,native2);assert.equal(r.purchaseSource.mode,'original');assert.equal(discoveryMetrics(r).sourcingCount,0);assert.equal(discoveryMetrics(r).sourcingElapsedMs,null);
 await cmd(a,native2,'delete');await cmd(a,native2,'restore');r=await store.detail(a,native2);assert.equal(r.owner,null);assert(r.events.some(e=>e.event_type==='discovery.delete'));
 await assert.rejects(cmd(a,native2,'complete-library'),/系统确认/);
 const many=await Promise.all(Array.from({length:12},(_,i)=>add('https://item.rakuten.co.jp/closeout/concurrent-'+i)));const nums=await Promise.all(many.map(async x=>(await store.detail(a,x)).discoveryNo));assert.equal(new Set(nums).size,12);
 await p.query("INSERT INTO discovery_number_counters VALUES('991231',999)");await assert.rejects(p.query("SELECT allocate_discovery_no('2099-12-31T01:00:00Z')"),/999/);
 console.log(JSON.stringify({passed:true,checks:['JST historical number and rerun','concurrent claim one winner','claimant protection','release/reclaim history','exact long1688 ID matching','completion and personnel evidence','duplicate receive idempotency','native1688 no sourcing workload','softdelete and restore','manual completion denied','concurrent unique numbers','capacity rejection'],native}));
}finally{await p.query('DROP SCHEMA IF EXISTS '+schema+' CASCADE');await p.end();}
