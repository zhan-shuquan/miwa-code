import assert from 'node:assert/strict';
import {mkdtemp,writeFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import puppeteer from 'puppeteer-core';
import {workHomeFixture} from './work-home-p0-fixture.mjs';
const f=await workHomeFixture(),dir=await mkdtemp(join(tmpdir(),'aione-v11-ui-'));
let browser;
const api=async(path,body,method='POST',person)=>{const r=await fetch(f.base+'/api/v1/work-home'+path,{method:body===undefined?'GET':method,headers:{'Content-Type':'application/json',...(person?{'x-test-person':person}:{})},...(body===undefined?{}:{body:JSON.stringify(body)})});return {status:r.status,data:await r.json()};};
const click=async(frame,text)=>{await frame.waitForFunction(t=>[...document.querySelectorAll('button')].some(b=>b.textContent.trim()===t&&!b.disabled&&b.getBoundingClientRect().width),{},text);await frame.evaluate(t=>[...document.querySelectorAll('button')].find(b=>b.textContent.trim()===t&&!b.disabled&&b.getBoundingClientRect().width).click(),text);};
const synced=frame=>frame.waitForFunction(()=>document.querySelector('footer')?.textContent.includes('已同步'),{timeout:30000});
const enter=async(frame,sel,text)=>{const el=await frame.waitForSelector(sel,{visible:true});await el.evaluate(e=>{e.focus();e.select();});await el.press('Backspace');await el.type(text);await el.evaluate(e=>e.blur());};
try{
  const r=await api('',{content:'AIONE系统建设 隔离验收记录',homeId:'business-home',requestId:crypto.randomUUID()});
  assert.equal(r.status,201);const id=r.data.workItem.id;
  const plan=await api('/'+id+'/plan',{recordVersion:r.data.workItem.recordVersion,requestId:crypto.randomUUID(),homeId:'business-home',steps:[{id:'step-ui-test',text:'验证工作记录',done:false}],currentStepId:'step-ui-test',nextAction:'验证工作记录',resume:{paused:false,pauseNote:'',drafts:{}}},'PATCH');assert.equal(plan.status,200);
  const start=await api('/'+id+'/start',{recordVersion:plan.data.workItem.recordVersion,requestId:crypto.randomUUID()});assert.equal(start.status,200);
  browser=await puppeteer.launch({executablePath:process.env.CHROME_PATH||'/usr/bin/google-chrome',headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});
  async function session(width,height){
    const c=await browser.createBrowserContext(),p=await c.newPage();await p.setViewport({width,height});
    p.on('pageerror',e=>console.error('UI error',e.message));
    p.on('dialog',d=>{console.error('UI dialog:',d.message());d.dismiss();});
    await p.goto(f.base+'/?workHomeV11=1#/work-mine',{waitUntil:'domcontentloaded'});
    const iframe=await p.waitForSelector('#aione-work-v11-frame',{timeout:45000});
    const frame=await iframe.contentFrame();await synced(frame);return {p,frame,c};
  }
  const a=await session(1440,900);await click(a.frame,'继续工作');await synced(a.frame);
  const sel='textarea[aria-label="验证工作记录 内容"]';
  await enter(a.frame,sel,'desktop record verification');await click(a.frame,'工作记录');await synced(a.frame);
  await click(a.frame,'添加内容');
  await enter(a.frame,'textarea[aria-label="添加资料"]','https://drive.google.com/file/d/isolated_test_original/view');await click(a.frame,'保存资料');await synced(a.frame);
  await click(a.frame,'添加内容');
  const doc=join(dir,'evidence.txt'),png=join(dir,'evidence.png');
  const pngBytes=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aR1sAAAAASUVORK5CYII=','base64');
  await writeFile(doc,'real attachment bytes');await writeFile(png,pngBytes);
  const input=await a.frame.waitForSelector('input[type=file]');await input.uploadFile(doc,png);
  await a.frame.waitForFunction(()=>[...document.querySelectorAll('button')].filter(b=>b.textContent==='打开原始文件').length>=2,{timeout:30000});await synced(a.frame);
  await enter(a.frame,sel,'resume draft from desktop');await click(a.frame,'暂时中断');await enter(a.frame,'input[autofocus], .note input','continue from mobile');await click(a.frame,'保存位置并返回');await synced(a.frame);
  const detail=await api('/'+id+'/execution');assert.equal(detail.status,200);
  assert.equal(detail.data.workItem.metadata.resume.paused,true);assert.equal(detail.data.workItem.metadata.resume.drafts['step-ui-test'],'resume draft from desktop');
  assert.equal(detail.data.workItem.metadata.resume.pauseNote,'continue from mobile');
  assert(detail.data.evidence.some(e=>e.summary==='desktop record verification'));
  assert(detail.data.evidence.some(e=>e.evidenceUri==='https://drive.google.com/file/d/isolated_test_original/view'));
  for(const [name,bytes] of [['evidence.txt',Buffer.from('real attachment bytes')],['evidence.png',pngBytes]]){
    const ev=detail.data.evidence.find(e=>e.payload?.attachment?.name===name);assert(ev,name);
    const got=await api('/'+id+'/attachments/'+ev.id);assert.equal(got.status,200);assert.deepEqual(Buffer.from(got.data.base64,'base64'),bytes);
    const forbidden=await api('/'+id+'/attachments/'+ev.id,undefined,'GET','other-isolated-person');assert([403,404].includes(forbidden.status));
  }
  const b=await session(390,844);await click(b.frame,'继续工作');await b.frame.waitForFunction(sel=>document.querySelector(sel)?.value==='resume draft from desktop',{},sel);await synced(b.frame);
  await enter(b.frame,sel,'mobile record verification');await click(b.frame,'工作记录');await synced(b.frame);
  const latest=await api('/'+id+'/execution');assert(latest.data.evidence.some(e=>e.summary==='mobile record verification'),JSON.stringify(latest.data.evidence.map(e=>e.summary)));
  await a.p.reload({waitUntil:'domcontentloaded'});const af=await (await a.p.waitForSelector('#aione-work-v11-frame')).contentFrame();await synced(af);await click(af,'继续工作');await af.waitForFunction(()=>document.body.textContent.includes('mobile record verification'));
  // New-work entry must create its own canonical record, not just open seeded tasks.
  const c=await session(1440,900);
  await click(c.frame,'开展工作');
  await enter(c.frame,'textarea[aria-label="工作内容"]','AIONE系统建设 新建验收\n1. 核实工作资料\n2. 确认实际成果');
  await click(c.frame,'开始');
  await c.frame.waitForFunction(()=>[...document.querySelectorAll('button')].some(b=>['确认并开始','不是同一项，单独开展'].includes(b.textContent.trim())));
  if(await c.frame.evaluate(()=>[...document.querySelectorAll('button')].some(b=>b.textContent.trim()==='不是同一项，单独开展')))await click(c.frame,'不是同一项，单独开展');
  await click(c.frame,'确认并开始');await synced(c.frame);
  const fresh=await api('?scope=related&limit=100');assert.equal(fresh.status,200);
  const created=fresh.data.items.find(w=>w.title.includes('新建验收'));assert(created,'UI did not create the new canonical work');
  let newDetail=await api('/'+created.id+'/execution');
  assert.equal(newDetail.data.workItem.metadata.homeId,'business-home');
  assert.equal(newDetail.data.workItem.status,'in_progress');
  assert.deepEqual(newDetail.data.workItem.metadata.workPlan.steps.map(s=>s.text),['核实工作资料','确认实际成果']);
  await enter(c.frame,'textarea[aria-label="核实工作资料 内容"]','source verified by UI');
  await click(c.frame,'工作记录');await synced(c.frame);
  await click(c.frame,'完成这一步');await synced(c.frame);
  await enter(c.frame,'textarea[aria-label="确认实际成果 内容"]','UI closure fact');
  await click(c.frame,'业务事实');await synced(c.frame);
  await click(c.frame,'完成这一步');await synced(c.frame);
  await click(c.frame,'确认工作完成');await synced(c.frame);
  newDetail=await api('/'+created.id+'/execution');
  assert.equal(newDetail.data.workItem.status,'completed');
  assert(newDetail.data.results.some(x=>x.textValue==='UI closure fact'));
  console.log('PASS new work through V1.1 UI: business-home, two steps, actual record, result fact and completion.');
  console.log('PASS V1.1 desktop + mobile viewport separate sessions: work record, Drive link, original text/image bytes, unauthorized download denied, pause note, draft and current position, mobile write visible on desktop reload.');
}catch(e){console.error(e);throw e;}finally{await browser?.close();await f.close();await rm(dir,{recursive:true,force:true});}
