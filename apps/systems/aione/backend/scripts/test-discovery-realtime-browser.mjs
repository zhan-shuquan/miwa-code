import assert from 'node:assert/strict';
import {readFile,mkdir,writeFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {once} from 'node:events';
import pg from 'pg';
import express from 'express';
import puppeteer from 'puppeteer-core';
import {activationFixture} from './activation-test-fixture.mjs';
import {createEmployeeAuthHttp,SESSION_COOKIE} from '../src/http/employee-auth.js';
import {createEmployeeDeviceGateway} from '../src/http/employee-device-gateway.js';

const schema='test_realtime_'+crypto.randomUUID().replaceAll('-','');
const f=await activationFixture({schema}),pool=f.pool,origin='https://aione.miwa-happyhouse.com',ws='/api/v1/discovery/workspace';
pool.options.max=3;
const servers=[],pools=[pool],contexts=[],checks=[],timings=[];let browser;
try{
  await pool.query('CREATE TABLE product_opportunities(id text PRIMARY KEY,selection_no text,source_url text,selection_workspace jsonb,archived_at timestamptz,record_version integer default 1,updated_at timestamptz); CREATE TABLE selection_identity_keys(identity_key text PRIMARY KEY,selection_id text)');
  for(const name of ['0210_product_discovery.sql','0214_device_authorization.sql','0215_discovery_business_closeout.sql'])await pool.query(await readFile(new URL('../../../../../data-code/migrations/'+name,import.meta.url),'utf8'));
  const auth=createEmployeeAuthHttp(pool,{allowActiveEmployees:true});const sessions=[];
  for(const id of ['86000','86001','86009']){
    const e=await f.add();await pool.query('UPDATE people SET id=$1,display_name=$2 WHERE id=$3',[id,'隔离验收'+id,e.memberId]);e.memberId=id;e.name='隔离验收'+id;e.businessPermissions.collect=true;e.businessPermissions.research=true;await f.sync();
    const temporary='Realtime-temporary-2026!',password='Realtime-test-password-2026!';await auth.service.resetPassword({personId:id,temporaryPassword:temporary,actor:'isolated-test'});
    const s=await auth.service.login({account:id,password:temporary,address:id});await auth.service.changePassword(s.token,{currentPassword:temporary,newPassword:password});sessions.push((await auth.service.login({account:id,password,address:id})).token);
  }
  for(let i=0;i<2;i++){
    const p=i?new pg.Pool({connectionString:'postgres://aione_test:isolated-local-test-only@127.0.0.1:15432/aione_activation_test',options:'-c search_path='+schema,max:3}):pool;if(i)pools.push(p);
    const app=express();app.use(express.json());app.use(createEmployeeDeviceGateway(p,auth.service,{origin}));app.use('/api/v1/auth',auth.router);
    app.use(express.static(fileURLToPath(new URL('../../',import.meta.url))));
    const server=app.listen(0,'127.0.0.1');await once(server,'listening');servers.push(server);
  }
  const bases=servers.map(s=>'http://127.0.0.1:'+s.address().port);
  const request=async(i,path,body,key=crypto.randomUUID())=>{const r=await fetch(bases[i%2]+ws+path,{method:body?'POST':'GET',headers:{cookie:SESSION_COOKIE+'='+sessions[i],origin,'x-aione-request':'1','content-type':'application/json','idempotency-key':key},body:body?JSON.stringify(body):undefined});return {status:r.status,body:await r.json()};};
  const added=await request(0,'/sources',{text:'https://item.rakuten.co.jp/isolated/realtime-p0'});assert.equal(added.status,200);const id=added.body.results[0].id;
  const selector='[data-object-id="'+id+'"]';
  browser=await puppeteer.launch({executablePath:process.env.CHROME_PATH||'C:/Program Files/Google/Chrome/Application/chrome.exe',headless:true,args:['--no-sandbox']});
  const pages=[];const errors=[];
  for(let i=0;i<3;i++){
    const context=await browser.createBrowserContext();contexts.push(context);const page=await context.newPage();pages.push(page);await page.setViewport({width:1440,height:1000});
    page.on('pageerror',e=>errors.push(e.message));await page.evaluateOnNewDocument(()=>{window.AIONE_API_BASE_URL=window.location.origin;});await page.setRequestInterception(true);
    page.on('request',r=>{if(!r.url().startsWith(bases[i%2])){void r.abort();return;}void r.continue({headers:{...r.headers(),cookie:SESSION_COOKIE+'='+sessions[i],origin}});});
    await page.goto(bases[i%2]+'/index.html#/product-home?view=discovery',{waitUntil:'domcontentloaded'});
    await page.waitForSelector('[data-discovery-state=all]',{timeout:20000}).catch(async e=>{console.error(JSON.stringify({errors,body:await page.$eval('body',x=>x.innerText.slice(0,1800))}));throw e;});
    await page.waitForFunction(()=>document.querySelector('[data-realtime="connected"]'));
    await page.click('[data-discovery-state=all]');
    await page.waitForSelector(selector+' [data-object-action=claim]');
  }
  // Three independent cookie sessions; two backend pool/listener instances.
  const observe=async(p,owner)=>p.waitForFunction((sel,expected)=>{const c=[...document.querySelectorAll(sel)].find(el=>el.getClientRects().length);return c&&(expected?c.dataset.owner===expected&&!c.querySelector('[data-object-action=claim]'):!!c.querySelector('[data-object-action=claim]'));},{timeout:1000},selector,owner);
  // CURRENT uses the all-work tab, not a duplicate claim-state filter.
  for(const p of pages){assert.equal(await p.$('[data-workspace-filter-key=progress]'),null);assert.equal(await p.$eval('[data-discovery-state=all]',b=>b.getAttribute('aria-pressed')),'true');}
  let start=performance.now();await pages[0].click(selector+' [data-object-action=claim]');await Promise.all(pages.map(p=>observe(p,'86000')));timings.push({operation:'claim',milliseconds:Math.round(performance.now()-start)});
  let record=(await request(0,'/sources/'+id)).body;assert.equal(record.owner,'86000');assert(record.claimedAt);const firstAt=record.claimedAt;
  assert.equal((await request(1,'/sources/'+id+'/command',{action:'claim'})).status,403);
  assert.equal(record.events.filter(e=>e.event_type==='discovery.claim').length,1);
  await pages[0].locator(selector+' summary').click();start=performance.now();await pages[0].locator(selector+' [data-object-action=unclaim]').click();await Promise.all(pages.map(p=>observe(p,null)));timings.push({operation:'unclaim',milliseconds:Math.round(performance.now()-start)});
  await pages[1].click('[data-workspace-view=list]');
  await pages[2].click('[data-batch-enter]');await pages[2].waitForSelector('[data-batch-all]',{visible:true,timeout:3000}).catch(async e=>{console.error(await pages[2].$eval('[data-workspace-batch]',e=>e.outerHTML));throw e;});await pages[2].click('[data-batch-all]');
  assert.equal(await pages[2].$eval('[data-batch-confirm]',b=>b.disabled),false);
  const key=crypto.randomUUID();const concurrent=await Promise.all([request(0,'/sources/'+id+'/command',{action:'claim'},key),request(1,'/sources/'+id+'/command',{action:'claim'}),request(2,'/sources/'+id+'/command',{action:'claim'})]);assert.equal(concurrent.filter(x=>x.status===200).length,1);
  record=(await request(0,'/sources/'+id)).body;const winner=['86000','86001','86009'].indexOf(record.owner);await Promise.all(pages.map(p=>observe(p,record.owner)));
  await mkdir('preflight-output',{recursive:true});
  for(let i=0;i<3;i++)await pages[i].screenshot({path:'preflight-output/realtime-'+['86000','86001','86009'][i]+'.png',fullPage:true});
  const count=record.events.length;if(winner===0){assert.equal((await request(0,'/sources/'+id+'/command',{action:'claim'},key)).status,200);assert.equal((await request(0,'/sources/'+id)).body.events.length,count);}
  for(let i=0;i<3;i++)assert.equal(await pages[i].$eval('[data-discovery-state=available]',b=>b.textContent),'待认领 · 0');
  if(winner!==2){assert.equal(await pages[2].$eval('[data-batch-count]',b=>b.textContent),'已选 0 条');assert.equal(await pages[2].$eval('[data-batch-confirm]',b=>b.disabled),true);}
  checks.push('card/list claimant and timestamp; unclaimed count; stale batch eligibility removed');
  assert.equal(record.workSessions.length,2);assert.equal(record.workSessions[0].startAt,firstAt);checks.push('three sessions / two backend instances: claim release and one concurrent winner; preserved work history');
  // Disconnect an observer, change ownership, reconnect without refresh.
  const observer=(winner+1)%3;await pages[observer].setOfflineMode(true);await request(winner,'/sources/'+id+'/command',{action:'unclaim'});await pages[observer].setOfflineMode(false);await observe(pages[observer],null);checks.push('network reconnect reconciles authoritative snapshot');
  // An idempotent retry never adds another event, work session or notification.
  const onceKey=crypto.randomUUID();await request(0,'/sources/'+id+'/command',{action:'claim'},onceKey);
  const before=(await request(0,'/sources/'+id)).body;
  await request(0,'/sources/'+id+'/command',{action:'claim'},onceKey);
  const after=(await request(0,'/sources/'+id)).body;
  assert.equal(before.events.length,after.events.length);assert.equal(before.workSessions.length,after.workSessions.length);
  await request(0,'/sources/'+id+'/command',{action:'unclaim'});
  // Cross the real 45-second proxy-safe stream lifetime without a page refresh.
  let readyEvents=0;
  const cdp=await pages[1].createCDPSession();await cdp.send('Network.enable');
  cdp.on('Network.eventSourceMessageReceived',e=>{if(e.eventName==='ready')readyEvents++;});
  const deadline=Date.now()+48000;while(!readyEvents&&Date.now()<deadline)await new Promise(r=>setTimeout(r,100));
  assert(readyEvents>0,'SSE did not reconnect after server stream rotation');
  await request(0,'/sources/'+id+'/command',{action:'claim'});await observe(pages[1],'86000');
  await request(0,'/sources/'+id+'/command',{action:'unclaim'});await observe(pages[1],null);
  await cdp.detach();checks.push('45-second stream rotation reconnects and continues updating without refresh');
  const draftAdded=await request(0,'/sources',{text:'https://item.rakuten.co.jp/isolated/unsaved-draft'});
  const draftId=draftAdded.body.results[0].id,draftSelector='dialog[open] [data-purchase-url]';
  await request(0,'/sources/'+draftId+'/command',{action:'claim'});
  await pages[0].locator('[data-object-id="'+draftId+'"] [data-object-action=candidate]').click();
  await pages[0].waitForSelector(draftSelector,{visible:true});
  await pages[0].type(draftSelector,'https://detail.1688.com/offer/12345678901234567890.html');
  await request(1,'/sources/'+id+'/command',{action:'claim'});await observe(pages[0],'86001');
  assert.equal(await pages[0].$eval(draftSelector,e=>e.value),'https://detail.1688.com/offer/12345678901234567890.html');
  assert.equal(await pages[0].$eval(draftSelector,e=>e===document.activeElement),true);
  await request(1,'/sources/'+id+'/command',{action:'unclaim'});
  checks.push('another employee claim preserves unsaved 1688 link and active input focus');
  // A new stream always rechecks the current authenticated identity.
  const anonymous=await fetch(bases[0]+ws+'/events');assert.equal(anonymous.status,401);
  const cross=await fetch(bases[0]+ws+'/events',{headers:{origin:'https://evil.invalid',cookie:SESSION_COOKIE+'='+sessions[0]}});assert.equal(cross.status,403);
  await auth.service.logout(sessions[2]);await request(0,'/sources/'+id+'/command',{action:'claim'});
  await pages[2].waitForFunction(()=>document.querySelector('[data-realtime=unauthorized]'),{timeout:2000});
  assert.equal(await pages[2].$('[data-object-id]'),null);
  assert.equal(await pages[2].$eval('[data-add]',b=>b.disabled),true);
  checks.push('idempotent replay no duplicate work/events; anonymous and cross-origin denied; revoked session disconnected and stale UI removed');
  assert.equal(errors.length,0,errors.join('\n'));assert(timings.every(t=>t.milliseconds<1000));
  const report={passed:true,isolated:true,productionTouched:false,identities:['86000','86001','86009'],timings,checks};
  await mkdir('preflight-output',{recursive:true});await writeFile('preflight-output/discovery-realtime.json',JSON.stringify(report,null,2));console.log(JSON.stringify(report));
}finally{
  await browser?.close();for(const s of servers){s.closeAllConnections();s.close();}
  // Last SSE releases its LISTEN connection on close; no production schema is reachable.
  await new Promise(r=>setTimeout(r,100));for(const p of pools.slice(1))await p.end();
  await pool.query('DROP SCHEMA '+schema+' CASCADE');await pool.end();
}
