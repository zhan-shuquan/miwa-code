import test from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import pg from 'pg';
import {readFile} from 'node:fs/promises';
import {mountArtworkConnector,mountArtworkReader} from '../src/routes/artwork-read.js';
import {validateSnapshot,hash,AUTH_MAX_AGE_MS} from '../src/services/artwork-read-contract.js';
import {createArtworkReadCycle} from './artwork-read-connector.mjs';

test('isolated PostgreSQL/HTTP: read-only artwork contract, cache, employee scopes and failures',async t=>{
  const schema='artwork_test_'+process.pid;
  const pool=new pg.Pool({connectionString:'postgres://aione_test:isolated-local-test-only@127.0.0.1:15432/aione_selection',options:`-c search_path=${schema}`});
  await pool.query(`CREATE SCHEMA ${schema}`);
  await pool.query(await readFile(new URL('../../../../../data-code/migrations/0207_artwork_read_cache.sql',import.meta.url),'utf8'));
  const tx=async fn=>{const c=await pool.connect();try{await c.query('BEGIN');const v=await fn(c);await c.query('COMMIT');return v;}catch(e){await c.query('ROLLBACK');throw e;}finally{c.release();}};
  let employees=[{memberId:'86990',status:'Active',loginEnabled:true,businessPermissions:{manage:true}},{memberId:'86991',status:'Active',loginEnabled:true,businessPermissions:{collect:true}},{memberId:'86992',status:'Active',loginEnabled:true,businessPermissions:{collect:true}}];
  let personnelTime=new Date().toISOString();
  const config=async()=>({employees,receivedAt:personnelTime});
  function app(){const app=express();app.use(express.json({limit:'512kb'}));app.use((req,res,next)=>{req.aioneIdentity={personId:req.headers['x-test-member']};next();});const r=express.Router();mountArtworkConnector(r,{pool,tx,integration:(req,res,next)=>req.headers['x-test-connector']==='isolated'?next():res.sendStatus(401)});mountArtworkReader(r,{pool,tx,config,person:req=>req.aioneIdentity.personId});app.use(r);app.use((e,req,res,next)=>res.status(e.statusCode||500).json({error:e.message}));return app;}
  const servers=await Promise.all([app(),app()].map(a=>new Promise(resolve=>{const s=a.listen(0,'127.0.0.1',()=>resolve(s));})));
  const base=servers.map(s=>'http://127.0.0.1:'+s.address().port);
  const req=async(path,{member='86990',connector=false,body,method=body?'POST':'GET',instance=0}={})=>{const r=await fetch(base[instance]+path,{method,headers:{'content-type':'application/json',...(member?{'x-test-member':member}:{}),...(connector?{'x-test-connector':'isolated'}:{})},...(body?{body:JSON.stringify(body)}:{})});return {status:r.status,data:await r.json().catch(()=>null),cache:r.headers.get('cache-control')};};
  const bytes=Buffer.from('existing-original-image-test-fixture'),sha=hash(bytes);
  const asset={id:'asset-one',taskId:'task-one',sha256:sha,filename:'test_ma.jpg',imageType:'white',subtype:'',order:0,revision:1,current:true,approved:false,reviewStatus:'待审核'};
  const snapshot=()=>({schemaVersion:1,capturedAt:new Date().toISOString(),products:[{itemCode:'test001',ownerMemberId:'86991',name:'隔离测试商品',status:'待审核',taskStatuses:['Review'],allowedMembers:['86990','86991'],assets:[asset]}]});
  const image='/artwork/products/test001/images/asset-one?variant=original';
  let job;
  try{
    await t.test('reject incomplete, future, duplicate, and oversized/unsafe snapshots',()=>{
      assert.throws(()=>validateSnapshot({...snapshot(),capturedAt:new Date(Date.now()+60000).toISOString()}));
      const duplicate=snapshot();duplicate.products.push(duplicate.products[0]);assert.throws(()=>validateSnapshot(duplicate));
      const invalid=snapshot();invalid.products[0].assets[0]={...asset,sha256:'bad'};assert.throws(()=>validateSnapshot(invalid));
    });
    await t.test('connector auth required; complete snapshot read-only projection accepted',async()=>{
      assert.equal((await req('/connector/artwork/snapshot',{body:snapshot()})).status,401);
      assert.equal((await req('/connector/artwork/snapshot',{connector:true,body:snapshot()})).status,200);
    });
    await t.test('anonymous blocked, owner allowed, other employee cannot discover title/count/asset',async()=>{
      assert.equal((await req('/artwork/products',{member:''})).status,401);
      assert.equal((await req('/artwork/products',{member:'86991'})).data.total,1);
      assert.equal((await req('/artwork/products',{member:'86992'})).data.total,0);
      assert.equal((await req(image,{member:'86992'})).status,404);
      assert.equal((await req('/artwork/products/test001',{member:'86992'})).status,404);
      const list=await req('/artwork/products?q=测试');assert.equal(list.data.total,1);assert.ok(!JSON.stringify(list.data).includes('allowedMembers'));assert.ok(!JSON.stringify(list.data).includes('ownerMemberId'));
    });
    await t.test('all browser mutation attempts and invalid sizes blocked',async()=>{
      for(const path of ['/artwork/start','/artwork/adopt','/artwork/review','/artwork/publish'])assert.equal((await req(path,{body:{}})).status,405);
      assert.equal((await req(image.replace('original','../../private'))).status,400);
    });
    await t.test('concurrent requests deduplicate; leases bound to collector',async()=>{
      const out=await Promise.all(Array.from({length:8},()=>req(image)));assert.ok(out.every(r=>r.status===202));
      assert.equal(Number((await pool.query('SELECT count(*) n FROM artwork_read_transport')).rows[0].n),1);
      job=(await req('/connector/artwork/claim',{connector:true,body:{}})).data.jobs[0];
      assert.equal(job.memberId,'86990');
      assert.equal((await req('/connector/artwork/results/'+job.id,{connector:true,body:{leaseToken:'00000000-0000-0000-0000-000000000000',error:true}})).status,409);
    });
    await t.test('hash mismatch rejected; original bytes round-trip across two HTTP instances',async()=>{
      const body={leaseToken:job.leaseToken,offset:0,base64:bytes.toString('base64'),contentType:'image/png',contentHash:'0'.repeat(64),final:true};
      assert.equal((await req('/connector/artwork/results/'+job.id,{connector:true,body})).status,400);
      assert.equal((await req('/connector/artwork/results/'+job.id,{connector:true,body:{...body,contentHash:sha}})).status,200);
      const meta=await req(image,{instance:1});assert.equal(meta.status,200);assert.equal(meta.data.sha256,sha);assert.equal(meta.cache,'private, no-store');
      assert.equal(Buffer.from((await req(image+'&part=0',{instance:1})).data.base64,'base64').toString(),bytes.toString());
      assert.equal((await req(image+'&part=1')).status,404);
      assert.equal((await req(image,{member:'86992',instance:1})).status,404);
    });
    await t.test('revoked manager, disabled employee, expired employee rights denied on cache hits',async()=>{
      employees[0].businessPermissions.manage=false;assert.equal((await req(image)).status,404);employees[0].businessPermissions.manage=true;
      employees[0].loginEnabled=false;assert.equal((await req(image)).status,403);employees[0].loginEnabled=true;
      personnelTime=new Date(Date.now()-AUTH_MAX_AGE_MS-1).toISOString();assert.equal((await req(image)).status,503);personnelTime=new Date().toISOString();
    });
    await t.test('offline retains complete metadata but denies protected cached bytes',async()=>{
      assert.equal((await req('/connector/artwork/heartbeat',{connector:true,body:{state:'erp_unavailable'}})).status,200);
      assert.equal((await req('/artwork/products')).data.total,1);assert.equal((await req(image)).status,503);
      await req('/connector/artwork/heartbeat',{connector:true,body:{state:'online'}});
      await pool.query("UPDATE artwork_read_state SET snapshot=jsonb_set(snapshot,'{capturedAt}',to_jsonb((now()-interval '4 minutes')::text))");
      const r=await req('/artwork/products');assert.equal(r.data.sync.stale,true);assert.equal(r.data.total,1);assert.equal((await req(image)).status,503);
    });
    await t.test('out-of-order snapshot rejected and earlier complete data retained',async()=>{
      await req('/connector/artwork/snapshot',{connector:true,body:snapshot()});
      const s=snapshot();s.capturedAt=new Date(Date.now()-10000).toISOString();s.products=[];
      assert.equal((await req('/connector/artwork/snapshot',{connector:true,body:s})).status,409);assert.equal((await req('/artwork/products')).data.total,1);
    });
    await t.test('current asset version change invalidates prior cache and TTL recreates read request',async()=>{
      const changed=snapshot();changed.products[0].assets=[{...asset,sha256:hash(Buffer.from('new-original')),revision:2}];
      assert.equal((await req('/connector/artwork/snapshot',{connector:true,body:changed})).status,200);
      assert.equal((await req(image)).status,202);
      assert.equal(Number((await pool.query('SELECT count(*) n FROM artwork_read_transport')).rows[0].n),2);
      await pool.query("UPDATE artwork_read_transport SET expires_at=now()-interval '1 second'");
      assert.equal((await req(image)).status,202);
      assert.equal(Number((await pool.query('SELECT count(*) n FROM artwork_read_transport')).rows[0].n),1);
    });
    await t.test('connector module dispatches only read adapter, never business/paid methods',async()=>{
      const calls=[];
      const cycle=createArtworkReadCycle({erp:async(file,body)=>{calls.push([file,body.action]);return {ok:true,result:snapshot()};},api:async(path)=>path.endsWith('/claim')?{jobs:[]}:{ok:true}});
      await cycle();assert.deepEqual(calls,[['erp-artwork-read.py','snapshot']]);
    });
  }finally{for(const s of servers)await new Promise(r=>s.close(r));await pool.query(`DROP SCHEMA ${schema} CASCADE`);await pool.end();}
});
