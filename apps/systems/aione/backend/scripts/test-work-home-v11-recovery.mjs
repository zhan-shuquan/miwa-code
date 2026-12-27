import assert from 'node:assert/strict';
import {mkdtemp,writeFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {randomBytes} from 'node:crypto';
import puppeteer from 'puppeteer-core';
import {workHomeFixture} from './work-home-p0-fixture.mjs';
import {createGateway} from './work-home-p0-gateway.mjs';
const f=await workHomeFixture(),dir=await mkdtemp(join(tmpdir(),'aione-recovery-'));
const ticket=randomBytes(32).toString('base64url'),other=randomBytes(32).toString('base64url');let origin='';
const gateway=await createGateway({upstream:f.base,accounts:[{personId:'p0-isolated-user',ticket},{personId:'other-isolated-person',ticket:other}],expiresAt:Date.now()+600000,v11:true,originProvider:()=>[origin]});origin=gateway.base;
let browser,p,frame,fault=null;const errors=[],requests=[];
const api=async(path='',body,method='POST')=>{const r=await fetch(f.base+'/api/v1/work-home'+path,{method:body===undefined?'GET':method,headers:{'Content-Type':'application/json'},...(body===undefined?{}:{body:JSON.stringify(body)})});assert(r.ok,await (!r.ok?r.text():Promise.resolve('')));return r.json();};
const click=async text=>{await frame.waitForFunction(t=>[...document.querySelectorAll('button')].some(b=>b.textContent.trim()===t&&!b.disabled&&b.getBoundingClientRect().width),{},text);await frame.evaluate(t=>[...document.querySelectorAll('button')].find(b=>b.textContent.trim()===t&&!b.disabled&&b.getBoundingClientRect().width).click(),text);};
const sync=()=>frame.waitForFunction(()=>document.querySelector('footer')?.textContent.includes('已同步'));
const failed=()=>frame.waitForFunction(()=>document.querySelector('footer')?.textContent.includes('重试保存'));
const enter=async(sel,text)=>{const e=await frame.waitForSelector(sel,{visible:true});await e.evaluate(x=>{x.focus();x.select();});await e.press('Backspace');await e.type(text);await e.evaluate(x=>x.blur());};
const reload=async()=>{await p.reload({waitUntil:'domcontentloaded'});frame=await(await p.waitForSelector('#aione-work-v11-frame')).contentFrame();};
const journal=()=>frame.evaluate(()=>Object.keys(localStorage).filter(k=>k.startsWith('aione.work.unsynced.v11:')&&!k.includes(':backup:')).map(k=>JSON.parse(localStorage[k])));
try{
  const created=await api('',{content:'Recovery desktop work',homeId:'business-home',requestId:crypto.randomUUID()});const id=created.workItem.id;
  const plan={homeId:'business-home',steps:[{id:'recovery-step',text:'恢复验证',done:false}],currentStepId:'recovery-step',nextAction:'恢复验证',resume:{paused:false,pauseNote:'',drafts:{}}};
  let x=await api('/'+id+'/plan',{...plan,recordVersion:created.workItem.recordVersion,requestId:crypto.randomUUID()},'PATCH');
  await api('/'+id+'/start',{recordVersion:x.workItem.recordVersion,requestId:crypto.randomUUID()});
  browser=await puppeteer.launch({executablePath:process.env.CHROME_PATH||'/usr/bin/google-chrome',headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});
  p=await browser.newPage();await p.setViewport({width:1440,height:1000});p.on('pageerror',e=>errors.push(e.message));p.on('dialog',d=>d.accept());
  await p.setRequestInterception(true);
  p.on('request',async req=>{
    const path=new URL(req.url()).pathname;
    if(path.startsWith('/api/v1/work-home')&&req.method()!=='GET')requests.push({path,body:req.postData()});
    if(fault&&fault.match(path,req.method())){
      const selected=fault;fault=null;
      try{if(selected.commit){const r=await fetch(f.base+path,{method:req.method(),headers:{'Content-Type':'application/json'},body:req.postData()});assert(r.ok,await r.text());}await req.abort('failed');}
      catch(e){errors.push(e.message);await req.abort('failed');}
    }else await req.continue();
  });
  await p.goto(origin+'/__gate#ticket='+ticket,{waitUntil:'domcontentloaded'});frame=await(await p.waitForSelector('#aione-work-v11-frame')).contentFrame();await sync();await click('继续工作');
  const sel='textarea[aria-label="恢复验证 内容"]';
  fault={match:path=>path.endsWith('/plan')};await enter(sel,'  offline original\nsecond line  ');await failed();
  assert((await journal())[0].s.works.some(w=>w.steps.some(s=>s.draft==='  offline original\nsecond line  ')));
  const first=requests.filter(r=>r.path.endsWith('/plan')).at(-1).body;
  await reload();await failed();await click('重试保存');await sync();
  assert.equal(requests.filter(r=>r.path.endsWith('/plan')).at(-1).body,first);
  assert.equal((await api('/'+id+'/execution')).workItem.metadata.resume.drafts['recovery-step'],'  offline original\nsecond line  ');
  assert.deepEqual(await journal(),[]);
  console.log('PASS pre-send failure, exact retry body/request ID, refresh restores verbatim draft, journal cleared after acknowledgement');

  await click('继续工作');fault={match:path=>path.endsWith('/evidence'),commit:true};await click('工作记录');await failed();
  const evidenceRequest=requests.filter(r=>r.path.endsWith('/evidence')).at(-1).body;
  await reload();await failed();await click('重试保存');await sync();
  assert.equal(requests.filter(r=>r.path.endsWith('/evidence')).at(-1).body,evidenceRequest);
  assert.equal((await api('/'+id+'/execution')).evidence.filter(e=>e.summary==='  offline original\nsecond line  ').length,1);
  console.log('PASS committed evidence response lost, reload and replay produce exactly one original record');

  await click('继续工作');await click('添加内容');const bytes=Buffer.from('original file restored after refresh');const file=join(dir,'recovery.txt');await writeFile(file,bytes);
  fault={match:path=>path.endsWith('/evidence')};await(await frame.waitForSelector('input[type=file]')).uploadFile(file);await failed();await reload();await failed();await click('重试保存');await sync();
  let detail=await api('/'+id+'/execution');const ev=detail.evidence.find(e=>e.payload?.attachment?.name==='recovery.txt');assert(ev);
  assert.deepEqual(Buffer.from((await api('/'+id+'/attachments/'+ev.id)).base64,'base64'),bytes);
  console.log('PASS failed original attachment survives refresh and downloads with identical bytes');

  // Use a new UI creation with a response lost after the database commit.
  await click('开展工作');await enter('textarea[aria-label="工作内容"]','AIONE系统建设 Unique lost response creation\n1. 核对原文');await click('开始');
  await frame.waitForFunction(()=>[...document.querySelectorAll('button')].some(b=>['确认并开始','不是同一项，单独开展'].includes(b.textContent.trim())));
  if(await frame.evaluate(()=>[...document.querySelectorAll('button')].some(b=>b.textContent.trim()==='不是同一项，单独开展')))await click('不是同一项，单独开展');
  fault={match:(path,method)=>path==='/api/v1/work-home'&&method==='POST',commit:true};await click('确认并开始');await failed();
  const createRequest=requests.filter(r=>r.path==='/api/v1/work-home').at(-1).body;
  await reload();await failed();await click('重试保存');await sync();
  assert.equal(requests.filter(r=>r.path==='/api/v1/work-home').at(-1).body,createRequest);
  assert.equal((await api('?scope=related&limit=100')).items.filter(w=>w.title.includes('Unique lost response')).length,1);
  console.log('PASS committed creation response lost: one canonical work after refresh/retry');

  // A second device updates the existing work. Keep the stale UI and local draft.
  await reload();await sync();
  await frame.evaluate(()=>{const b=[...document.querySelectorAll('button.wk')].find(b=>b.textContent.includes('Recovery desktop work'));if(!b)throw Error('original work card missing');b.click();});
  detail=await api('/'+id+'/execution');
  await api('/'+id+'/plan',{...plan,nextAction:'remote edit must survive',recordVersion:detail.workItem.recordVersion,requestId:crypto.randomUUID()},'PATCH');
  await enter(sel,'local conflict draft');await failed();await reload();await failed();await click('重试保存');await failed();
  assert.equal((await api('/'+id+'/execution')).workItem.metadata.nextAction,'remote edit must survive');
  assert((await journal())[0].s.works.find(w=>w.id===id).steps.some(s=>s.draft==='local conflict draft'));
  await Promise.all([frame.waitForNavigation({waitUntil:'domcontentloaded'}),click('保留副本并读取最新')]);frame=await(await p.waitForSelector('#aione-work-v11-frame')).contentFrame();await sync();
  assert(await frame.evaluate(()=>Object.keys(localStorage).some(k=>k.includes(':backup:')&&localStorage[k].includes('local conflict draft'))));
  console.log('PASS 409 preserves local draft, never rebases automatically, explicit backup/read-latest retains both versions');

  await frame.evaluate(()=>[...document.querySelectorAll('button.wk')].find(b=>b.textContent.includes('Recovery desktop work')).click());
  const countBefore=requests.length;
  await frame.evaluate(()=>{window.originalSetItem=Storage.prototype.setItem;Storage.prototype.setItem=function(k,v){if(k.startsWith('aione.work.unsynced.v11:'))throw new DOMException('quota','QuotaExceededError');return window.originalSetItem.call(this,k,v);};});
  await enter(sel,'quota draft');await failed();assert.equal(requests.length,countBefore,'No mutation may be sent without a durable journal');
  assert((await frame.$eval('footer',e=>e.innerText)).includes('草稿存储失败'));
  await frame.evaluate(()=>{Storage.prototype.setItem=window.originalSetItem;});await click('重试保存');await sync();
  assert.equal((await api('/'+id+'/execution')).workItem.metadata.resume.drafts['recovery-step'],'quota draft');
  console.log('PASS storage quota failure blocks writes, retains in-memory draft and permits explicit retry');

  fault={match:path=>path.endsWith('/plan')};await enter(sel,'private recovery for first user');await failed();
  await enter(sel,'private recovery edited after failure');await failed();
  await p.goto(origin+'/__gate#ticket='+other,{waitUntil:'domcontentloaded'});frame=await(await p.waitForSelector('#aione-work-v11-frame')).contentFrame();await sync();
  assert(!(await frame.$eval('body',e=>e.innerText)).includes('private recovery'));
  assert.equal(await frame.evaluate(()=>S.works.length),0);
  await p.goto(origin+'/__gate#ticket='+ticket,{waitUntil:'domcontentloaded'});frame=await(await p.waitForSelector('#aione-work-v11-frame')).contentFrame();await failed();await click('重试保存');await sync();
  assert.equal((await api('/'+id+'/execution')).workItem.metadata.resume.drafts['recovery-step'],'private recovery edited after failure');
  console.log('PASS identity-scoped recovery, edits after failure retained, account switch never displays another person’s journal');
  await frame.evaluate(()=>[...document.querySelectorAll('button.wk')].find(b=>b.textContent.includes('Recovery desktop work')).click());
  fault={match:path=>path.endsWith('/plan'),commit:true};await enter(sel,'committed draft with unknown response');await failed();
  detail=await api('/'+id+'/execution');
  await api('/'+id+'/plan',{...plan,nextAction:'later remote version survives replay',recordVersion:detail.workItem.recordVersion,requestId:crypto.randomUUID()},'PATCH');
  await reload();await failed();await click('重试保存');
  await frame.waitForFunction(()=>document.querySelector('footer').textContent.includes('后台版本已变化'));
  assert.equal((await api('/'+id+'/execution')).workItem.metadata.nextAction,'later remote version survives replay');
  assert((await journal())[0].s.works.find(w=>w.id===id).steps.some(s=>s.draft==='committed draft with unknown response'));
  console.log('PASS replay after a later remote edit cannot adopt the newest version and overwrite it');
  assert.deepEqual(errors,[]);console.log('PASS V1.1 desktop recovery browser scenarios, no render errors');
}catch(e){console.error('UI at failure:',await frame?.$eval('body',e=>e.innerText).catch(()=>''));console.error('requests',requests.map(r=>r.path));throw e;}finally{await browser?.close();await gateway.close();await f.close();await rm(dir,{recursive:true,force:true});}
