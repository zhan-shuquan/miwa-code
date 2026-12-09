import puppeteer from 'puppeteer-core';
import {fileURLToPath} from 'node:url';
import {mkdir} from 'node:fs/promises';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {once} from 'node:events';
import express from 'express';
import {activationFixture} from './activation-test-fixture.mjs';
import {createEmployeeAuthHttp,SESSION_COOKIE} from '../src/http/employee-auth.js';
import {createEmployeeDeviceGateway} from '../src/http/employee-device-gateway.js';
import {installRequestBodyParsers} from '../src/http/request-body.js';
const f=await activationFixture({schema:'test_discovery_'+crypto.randomUUID().replaceAll('-','')}),p=f.pool,origin='https://aione.miwa-happyhouse.com';
let server,browser;const checks=[];
try {
  for(const file of ['0210_product_discovery.sql','0214_device_authorization.sql']){
    let sql=await readFile(new URL('../../../../../data-code/migrations/'+file,import.meta.url),'utf8');
    if(file.startsWith('0210'))sql=sql.replace(/CREATE TABLE IF NOT EXISTS discovery_selection_links[^;]+;/,'');
    await p.query(sql);
  }
  await p.query('CREATE TABLE IF NOT EXISTS discovery_selection_links(record_id TEXT PRIMARY KEY,selection_id TEXT,purchase_key TEXT)');
  const a=await f.add(),b=await f.add();
  const auth=createEmployeeAuthHttp(p,{allowActiveEmployees:true});
  async function login(id){const temporary='Gateway-temporary-2026!',password='Gateway-final-password-2026!';await auth.service.resetPassword({personId:id,temporaryPassword:temporary,actor:'isolated-test'});const s=await auth.service.login({account:id,password:temporary,address:id});await auth.service.changePassword(s.token,{currentPassword:temporary,newPassword:password});return auth.service.login({account:id,password,address:id});}
  const sa=await login(a.memberId),sb=await login(b.memberId);
  assert.throws(()=>createEmployeeDeviceGateway(p,auth.service,{origin:'http://wrong.invalid'}));
  assert.throws(()=>createEmployeeDeviceGateway(p,null,{origin}));checks.push('startup origin and employee authentication guard');
  const app=express();installRequestBodyParsers(app);app.use(createEmployeeDeviceGateway(p,auth.service,{origin}));
  app.use('/api/v1/auth',auth.router);app.use(express.static(fileURLToPath(new URL('../../',import.meta.url))));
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

  const ws='/api/v1/discovery/workspace';
  assert.equal((await request(ws+'/sources')).status,401);
  assert.equal((await request(ws+'/sources',undefined,{token})).status,401);
  assert.equal((await request(ws+'/me',undefined,{session:sa.token})).data.personId,a.memberId);
  assert.equal((await request(ws+'/sources',payload,{session:sa.token,csrf:false})).status,403);
  const manual=await request(ws+'/sources',{text:payload.text,requestId:'manual-'+crypto.randomUUID()},{session:sa.token});
  assert.equal(manual.status,200);assert.equal(manual.data.results[0].id,first.data.results[0].id);
  const pc=await request('/api/v1/devices/start',{kind:'pc',label:'PC same object fixture'});
  await request('/api/v1/devices/approve',{code:new URL(pc.data.verification_uri).hash.slice(1)},{session:sa.token});
  const pg=await request('/api/v1/devices/exchange',{device_code:pc.data.device_code});
  const pcs=await request('/api/v1/discovery/sources',{...payload,requestId:'pc-'+crypto.randomUUID()},{token:pg.data.access_token});
  assert.equal(pcs.status,200);assert.equal(pcs.data.results[0].id,first.data.results[0].id);
  const listed=await request(ws+'/sources',undefined,{session:sa.token});assert.equal(listed.status,200);
  const row=listed.data.records.find(r=>r.id===first.data.results[0].id);
  assert.equal(row.discoverer,a.memberId);assert.equal(row.sources[0].channelId,'rakuten');assert(row.createdAt);
  assert.equal((await request(ws+'/sources/'+row.id,undefined,{session:sa.token})).status,200);
  async function command(session,id,action){const r=await fetch(base+ws+'/sources/'+id+'/command',{method:'POST',headers:{cookie:SESSION_COOKIE+'='+session,origin,'x-aione-request':'1','content-type':'application/json','idempotency-key':crypto.randomUUID()},body:JSON.stringify({action})});return {status:r.status,data:await r.json()};}
  assert.equal((await command(sb.token,row.id,'delete')).status,403);
  assert.equal((await command(sa.token,row.id,'delete')).status,200);
  assert(!(await request(ws+'/sources',undefined,{session:sa.token})).data.records.some(r=>r.id===row.id));
  assert.equal((await command(sa.token,row.id,'restore')).status,200);
  assert.equal((await command(sa.token,row.id,'complete-library')).status,200);
  const done=(await request(ws+'/sources',undefined,{session:sa.token})).data.records.find(r=>r.id===row.id);
  assert.equal(done.discoverer,row.discoverer);assert.equal(done.createdAt,row.createdAt);assert.equal(done.libraryCompletion.addedBy,a.memberId);
  assert.equal((await command(sa.token,row.id,'delete')).status,409);
  assert.equal((await command(sa.token,row.id,'complete-library')).status,409);
  assert.equal((await command(sa.token,row.id,'admit')).status,400);
  checks.push('phone + PC + manual share canonical record, original list/detail, server identity/channel/time, CSRF, own delete/undo, completion and immutable discoverer, no ERP operations');


  browser=await puppeteer.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe',headless:true,args:['--no-sandbox']});
  const page=await browser.newPage(),errors=[],failed=[];
  page.on('pageerror',e=>errors.push(e.message));page.on('response',r=>{if(r.status()>=400)failed.push(r.status()+' '+r.url())});
  await page.setViewport({width:1440,height:1000});
  await page.setRequestInterception(true);
  page.on('request',r=>{if(!r.url().startsWith(base)){r.abort();return;}r.continue({headers:{...r.headers(),cookie:SESSION_COOKIE+'='+sa.token,...(r.method()==='POST'?{origin}:{})}});});
  await page.goto(base+'/preview/workspace-v11/index.html#/product-home?view=discovery',{waitUntil:'networkidle0'});
  await page.waitForSelector('[data-discovery-state=all]',{timeout:12000}).catch(async e=>{console.error(JSON.stringify({errors,failed,body:await page.$eval('body',x=>x.innerText.slice(0,1000))}));throw e;});
  assert.deepEqual(await page.$$eval('[data-discovery-state]',els=>els.map(x=>x.dataset.discoveryState)),['all','pending','completed']);
  assert.equal(await page.$eval('[data-workspace-filter-key=discoverer]',x=>x.value),a.memberId);
  assert(await page.$eval('body',x=>x.innerText.includes('已加1688选品库')));
  assert.equal(await page.$$eval('[data-discovery-channels] .pw-channel',nodes=>nodes.length),32);
  await page.click('[data-channel-toggle]');assert(await page.$eval('#discovery-channel-rows',e=>e.hidden));await page.click('[data-channel-toggle]');
  for(const [kind,text] of [['guide','添加商品机会'],['videos','待录制'],['benefits','发现价值']]){
    await page.click('[data-help="'+kind+'"]');assert(await page.$eval('dialog[open]',(e,t)=>e.textContent.includes(t),text));await page.click('dialog[open] [data-close]');
  }
  assert.equal(await page.$('.miwa-object-card input[type=file]'),null);
  for(const suffix of ['701','702'])await request(ws+'/sources',{text:'https://detail.1688.com/offer/99002612099'+suffix+'.html',requestId:crypto.randomUUID()},{session:sa.token});
  await page.reload({waitUntil:'networkidle0'});await page.waitForSelector('[data-batch-enter]');
  await page.click('[data-discovery-state=pending]');await page.click('[data-batch-enter]');await page.click('[data-batch-all]');
  assert(await page.$eval('[data-batch-count]',e=>e.textContent.includes('2')));
  await page.click('[data-batch-action=delete]');await page.waitForSelector('dialog[open]');assert(await page.$eval('dialog[open]',e=>e.textContent.includes('删除 2 条')));
  await page.click('dialog[open] [data-close]');assert.equal((await request(ws+'/sources',undefined,{session:sa.token})).data.records.filter(r=>!r.libraryCompletion).length,2);
  await page.click('[data-batch-action=delete]');await page.click('dialog[open] [data-dialog-body] button');await page.waitForSelector('.miwa-action-toast button');
  await page.click('.miwa-action-toast button');await page.waitForFunction(()=>document.querySelectorAll('[data-batch-item]').length===2 || document.querySelectorAll('.miwa-object-card [data-object-action=complete-library]').length===2);
  if(await page.$eval('[data-batch-controls]',e=>e.hidden))await page.click('[data-batch-enter]');await page.click('[data-batch-all]');await page.click('[data-batch-confirm]');
  await page.waitForFunction(()=>document.querySelector('[data-discovery-state=completed]').textContent.includes('3'));
  await page.click('[data-discovery-state=all]');
  checks.push('32 channel entries, collapse, three auxiliary dialogs, no discovery image upload, batch deletion count/cancel/undo and batch completion');

  assert.equal(new URL(page.url()).pathname,'/preview/workspace-v11/index.html');
  await page.reload({waitUntil:'networkidle0'});
  await page.waitForSelector('[data-discovery-state=all]');
  assert.equal(new URL(page.url()).pathname,'/preview/workspace-v11/index.html');
  assert.equal(await page.$eval('[data-workspace-filter-key=discoverer]',x=>x.value),a.memberId);
  await page.locator('[data-add]').click();await page.locator('textarea[name=text]').fill('https://detail.1688.com/offer/99002612099988.html');
  await page.locator('dialog form button').click();await page.waitForFunction(()=>!document.querySelector('dialog[open]'));
  await page.waitForSelector('.miwa-object-card [data-object-action=delete]');
  await page.locator('.miwa-object-card [data-object-action=delete]').click();await page.waitForSelector('.miwa-action-toast button');
  await page.locator('.miwa-action-toast button').click();await page.waitForSelector('.miwa-object-card [data-object-action=delete]');
  await mkdir('preview-evidence/discovery-canonical',{recursive:true});
  await page.screenshot({path:'preview-evidence/discovery-canonical/original-cards.png',fullPage:true});
  await page.locator('.miwa-object-card [data-object-action=complete-library]').click();
  await page.waitForFunction(()=>document.querySelector('[data-discovery-state=completed]').textContent.includes('4'));
  await page.locator('[data-workspace-view="list"]').click();
  await page.waitForSelector('tbody tr');
  assert.deepEqual(await page.$$eval('thead th',els=>els.map(x=>x.textContent.trim()).filter(Boolean)),['发现人','发现渠道','发现时间','找同款','加选品库','完成时间','结果']);
  await page.screenshot({path:'preview-evidence/discovery-canonical/original-list.png',fullPage:true});
  assert.deepEqual(errors,[]);assert.deepEqual(failed,[]);
  checks.push('unchanged original workspace rendered with canonical employee session, real original tabs/self filter, manual add, delete/undo through same HTTP store');

  assert.equal((await request('/api/v1/devices/revoke',{id:g.data.device_id},{session:sb.token})).status,404);
  assert.equal((await request('/api/v1/devices/revoke',{id:g.data.device_id},{session:sa.token})).status,200);
  assert.equal((await request('/api/v1/discovery/sources',payload,{token})).status,401);checks.push('owner-only revocation and immediate rejection');
  assert.equal((await request('/api/v1/other',undefined,{token})).status,401);checks.push('device bearer does not open unrelated routes');
  console.log(JSON.stringify({passed:checks.length,checks,scope:'isolated synthetic HTTP + PostgreSQL; not production or iPhone acceptance'}));
} finally {if(browser)await browser.close();if(server){server.closeAllConnections();await new Promise(resolve=>server.close(resolve));}await p.end();}
