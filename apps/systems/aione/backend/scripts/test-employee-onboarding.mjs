import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {once} from 'node:events';
import express from 'express';
import {createEmployeeInvitationDelivery} from '../src/services/employee-invitation-delivery.js';
import {activationFixture} from './activation-test-fixture.mjs';
import {createEmployeeAuthHttp,SESSION_COOKIE} from '../src/http/employee-auth.js';
import {createEmployeeDeviceGateway} from '../src/http/employee-device-gateway.js';
import {installRequestBodyParsers} from '../src/http/request-body.js';
const f=await activationFixture(),p=f.pool,origin='https://aione.miwa-happyhouse.com';
let server;const checks=[];
try {
  for(const file of ['0210_product_discovery.sql','0214_device_authorization.sql']){
    let sql=await readFile(new URL('../../../../../data-code/migrations/'+file,import.meta.url),'utf8');
    if(file.startsWith('0210'))sql=sql.replace(/CREATE TABLE IF NOT EXISTS discovery_selection_links[^;]+;/,'');
    await p.query(sql);
  }
  await p.query('CREATE TABLE IF NOT EXISTS discovery_selection_links(record_id TEXT PRIMARY KEY,selection_id TEXT,purchase_key TEXT)');
  await p.query(await readFile(new URL('../../../../../data-code/migrations/0209_invitation_delivery.sql',import.meta.url),'utf8'));
  const a=await f.add(),b=await f.add();
  a.loginEmailVerified=false;b.loginEmailVerified=false;await f.sync();
  const auth=createEmployeeAuthHttp(p,{allowActiveEmployees:true});
  async function login(id){
    const e=f.employees.find(e=>e.memberId===id),captured=[];
    const delivery=createEmployeeInvitationDelivery(p,{allowActiveEmployees:true,mailer:{ready:true,send:async message=>{captured.push(message);return {id:'isolated-mail-receipt'};}}});
    const receipt=await delivery.send({memberId:id,requestId:crypto.randomUUID()},'isolated-platform-admin');
    assert.equal(receipt.state,'sent');assert.equal(captured.length,1);assert.equal(captured[0].email,e.loginEmail);
    const password='Employee chooses this onboarding password!';
    const result=await auth.service.activate({token:captured[0].token,memberId:id,email:e.loginEmail,newPassword:password,address:id});
    assert.equal(result.session.identity.personId,id);
    await assert.rejects(auth.service.activate({token:captured[0].token,memberId:id,email:e.loginEmail,newPassword:password,address:id}));
    const session=await auth.service.login({account:e.loginEmail,password,address:id});
    checks.push('invitation receipt -> own password -> verified email login -> single-use invitation');return session;
  }
  const sa=await login(a.memberId),sb=await login(b.memberId);
  assert.throws(()=>createEmployeeDeviceGateway(p,auth.service,{origin:'http://wrong.invalid'}));
  assert.throws(()=>createEmployeeDeviceGateway(p,null,{origin}));checks.push('startup origin and employee authentication guard');
  const app=express();installRequestBodyParsers(app);app.use(createEmployeeDeviceGateway(p,auth.service,{origin}));
  app.use((_req,res)=>res.status(401).json({error:'browser gate'}));
  app.use((err,_req,res,_next)=>res.status(err.status||500).json({error:'rejected'}));
  server=app.listen(0,'127.0.0.1');await once(server,'listening');const base='http://127.0.0.1:'+server.address().port;
  async function request(path,body,{session,token,csrf=true}={}){const h={};if(body!==undefined)h['content-type']='application/json';if(csrf){h.origin=origin;h['x-aione-request']='1';}if(session)h.cookie=SESSION_COOKIE+'='+session;if(token)h.authorization='Bearer '+token;const r=await fetch(base+path,{method:body===undefined?'GET':'POST',headers:h,body:body===undefined?undefined:JSON.stringify(body)});return {status:r.status,data:await r.json(),cache:r.headers.get('cache-control')};}
  const start=await request('/api/v1/devices/start',{kind:'iphone',label:'HTTP fixture'});assert.equal(start.status,200);assert.equal(start.cache,'no-store');assert(start.data.verification_uri.startsWith(origin+'/device-authorization.html#'));checks.push('formal origin pairing and no-store');
  const code=new URL(start.data.verification_uri).hash.slice(1);
  assert.equal((await request('/api/v1/devices/approve',{code},{csrf:false,session:sa.token})).status,403);
  assert.equal((await request('/api/v1/devices/approve',{code})).status,401);checks.push('CSRF and anonymous approval denied');
  assert.equal((await request('/api/v1/devices/approve',{code},{session:sa.token})).status,200);
  assert.equal((await request('/api/v1/devices/approve',{code},{session:sb.token})).status,409);checks.push('approval cannot transfer');
  const g=await request('/api/v1/devices/exchange',{device_code:start.data.device_code});assert.equal(g.status,200);const token=g.data.access_token;
  assert.equal((await request('/api/v1/devices/exchange',{device_code:start.data.device_code})).status,410);checks.push('single-use exchange');
  const payload={text:'https://item.rakuten.co.jp/gateway/'+crypto.randomUUID(),requestId:'ios-'+crypto.randomUUID()};
  assert.equal((await request('/api/v1/discovery/sources',payload,{session:sa.token})).status,401);
  assert.equal((await request('/api/v1/discovery/sources',payload,{token:sa.token})).status,401);checks.push('browser credential cannot submit as device');
  assert.equal((await request('/api/v1/discovery/sources',{...payload,discoverer:b.memberId},{token})).status,400);checks.push('caller identity injection denied');
  const first=await request('/api/v1/discovery/sources',payload,{token});assert.equal(first.status,200);assert.equal(first.data.saved,1);
  const again=await request('/api/v1/discovery/sources',{...payload,requestId:'ios-'+crypto.randomUUID()},{token});assert.equal(again.status,200);assert.equal(first.data.results[0].id,again.data.results[0].id);
  const record=(await p.query("SELECT body::jsonb->>'discoverer' AS discoverer FROM discovery_records WHERE id=$1",[first.data.results[0].id])).rows[0];assert.equal(record.discoverer,a.memberId);checks.push('real authenticated owner and repeated-source deduplication');
  assert.equal((await request('/api/v1/devices/start',{kind:'iphone',label:'x'.repeat(15000)})).status,413);
  assert.equal((await request('/api/v1/discovery/sources',{text:'x'.repeat(70000),requestId:'oversize'},{token})).status,413);checks.push('small request-body limits');
  assert.equal((await request('/api/v1/devices/revoke',{id:g.data.device_id},{session:sb.token})).status,404);
  assert.equal((await request('/api/v1/devices/revoke',{id:g.data.device_id},{session:sa.token})).status,200);
  assert.equal((await request('/api/v1/discovery/sources',payload,{token})).status,401);checks.push('owner-only revocation and immediate rejection');
  assert.equal((await request('/api/v1/other',undefined,{token})).status,401);checks.push('device bearer does not open unrelated routes');
  console.log(JSON.stringify({passed:checks.length,checks,scope:'isolated synthetic HTTP + PostgreSQL; not production or iPhone acceptance'}));
} finally {if(server){server.closeAllConnections();await new Promise(resolve=>server.close(resolve));}await p.end();}

