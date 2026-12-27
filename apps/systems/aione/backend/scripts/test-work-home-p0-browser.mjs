import puppeteer from 'puppeteer-core';
import assert from 'node:assert/strict';
import {mkdir,readFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
const base=process.env.WORK_HOME_PREVIEW_URL||'http://127.0.0.1:8789';
const gatewayConfig=process.env.WORK_HOME_GATEWAY_CONFIG?JSON.parse(await readFile(process.env.WORK_HOME_GATEWAY_CONFIG,'utf8')):null;
if(!/^http:\/\/127\.0\.0\.1:\d+$/.test(base)&&!(gatewayConfig?.origins.includes(base)&&/^https:\/\/[a-z-]+\.trycloudflare\.com$/.test(base)))throw Error('Only explicitly configured isolated preview allowed');
async function enter(page){if(gatewayConfig){await page.goto(base+'/__gate#ticket='+gatewayConfig.accounts[0].ticket,{waitUntil:'networkidle0'});await page.waitForSelector('[data-work-manual-create]');}const identity=await page.evaluate(async()=>{const r=await fetch('/__preview/identity');return r.json();});assert.equal(identity.canonicalIdentitySource,'isolated_test');}
const browser=await puppeteer.launch({executablePath:process.env.CHROME_PATH||'C:/Program Files/Google/Chrome/Application/chrome.exe',headless:true});
const out=new URL('../../../../../artifacts/work-home-p0/',import.meta.url);await mkdir(out,{recursive:true});
const errors=[],apiErrors=[];let aiCalls=0;
try{
 const mobile=await browser.newPage();await mobile.setViewport({width:390,height:844,isMobile:true,hasTouch:true,deviceScaleFactor:1});
 mobile.on('pageerror',e=>errors.push(e.message));mobile.on('response',r=>{if(r.url().includes('/api/')&&r.status()>=500)apiErrors.push([r.url(),r.status()]);});
 mobile.on('request',r=>{if(/\/ai-secretary\//.test(r.url()))aiCalls++;});
 if(!gatewayConfig)await mobile.goto(base+'/#/work-mine',{waitUntil:'networkidle0'});
 await enter(mobile);
 if(process.argv.includes('--probe')){console.log(JSON.stringify({text:(await mobile.$eval('body',e=>e.innerText)).slice(0,6000),errors,apiErrors}));await mobile.screenshot({path:fileURLToPath(new URL('probe.png',out)),fullPage:true});}
 else {
 await mobile.waitForSelector('[data-work-manual-create]',{timeout:15000});await mobile.click('[data-work-manual-create]');
 const title='[隔离验收] 手机开展工作 '+Date.now();await mobile.type('dialog[open] [name="content"]',title+'\n完整工作描述');await mobile.select('dialog[open] [name="homeId"]','business-home');
 await mobile.click('dialog[open] [type="submit"]');await mobile.waitForSelector('[data-work-plan-form]');
 await mobile.click('[data-step-add]');await mobile.type('[data-step-text]','整理产品方案');await mobile.click('[data-step-child]');
 await mobile.type('[data-step-id]:last-child [data-step-text]','保存GPT成果');
 const stepId=await mobile.$eval('[data-step-id]:last-child',e=>e.dataset.stepId);await mobile.select('[name="currentStepId"]',stepId);
 await mobile.type('[name="nextAction"]','电脑继续完善');await mobile.click('[data-work-plan-form] [type="submit"]');
 await mobile.waitForFunction(()=>document.querySelector('[data-work-plan-form] [data-save-status]')?.textContent.includes('已读取'));
 await mobile.click('[data-work-action="start"]');await mobile.waitForSelector('[data-work-toggle="complete"]');
 await mobile.click('[data-work-toggle="evidence"]');const original='GPT原文完整保留\n第二段 <HTML> & 正文\n'.repeat(120);
 await mobile.$eval('[data-work-evidence-form] [name="summary"]',(el,text)=>{el.value=text;el.dispatchEvent(new Event('input',{bubbles:true}));},original);
 await mobile.click('[data-work-evidence-form] [type="submit"]');await mobile.waitForFunction(text=>[...document.querySelectorAll('.miwa-work-evidence p')].some(e=>e.textContent===text),{},original);
 const url=mobile.url();assert(url.includes('workId='));
 const desktopContext=await browser.createBrowserContext(),desktop=await desktopContext.newPage();await desktop.setViewport({width:1440,height:1000});
 if(!gatewayConfig)await desktop.goto(base+'/',{waitUntil:'networkidle0'});await enter(desktop);
 await desktop.goto(url,{waitUntil:'networkidle0'});await desktop.waitForSelector('[data-work-plan-form]');
 assert.equal(await desktop.$eval('[name="nextAction"]',e=>e.value),'电脑继续完善');
 assert.equal(await desktop.$$eval('[data-step-id]',els=>els.length),2);
 await desktop.$eval('[name="nextAction"]',el=>{el.value='手机读取电脑的最新进度';el.dispatchEvent(new Event('input',{bubbles:true}));});
 await desktop.click('[data-work-plan-form] [type="submit"]');await desktop.waitForFunction(()=>document.querySelector('[data-work-plan-form] [data-save-status]')?.textContent.includes('已读取'));
 await mobile.reload({waitUntil:'networkidle0'});await mobile.waitForSelector('[data-work-plan-form]');assert.equal(await mobile.$eval('[name="nextAction"]',e=>e.value),'手机读取电脑的最新进度');
 assert(await mobile.$$eval('.miwa-work-evidence p',(els,text)=>els.some(e=>e.textContent===text),original));
 // Commit reaches PostgreSQL, but the browser loses the response. Retrying the
 // exact request must display success without creating a second evidence row.
 let loseResponse=true;
 await mobile.setRequestInterception(true);
 mobile.on('request',async req=>{
   if(loseResponse&&req.method()==='POST'&&req.url().endsWith('/evidence')){
     loseResponse=false;
     const cookie=(await mobile.cookies()).map(c=>c.name+'='+c.value).join('; ');
     const committed=await fetch(req.url(),{method:'POST',headers:{'content-type':'application/json',origin:base,cookie},body:req.postData()});assert.equal(committed.status,201);
     await req.abort('failed');
   }else await req.continue();
 });
 await mobile.click('[data-work-toggle="evidence"]');await mobile.type('[data-work-evidence-form] [name="summary"]','网络响应丢失的安全重试');
 await mobile.click('[data-work-evidence-form] [type="submit"]');
 await mobile.waitForFunction(()=>document.querySelector('[data-work-evidence-form] [data-save-status]')?.textContent.includes('未确认保存'));
 assert.equal(await mobile.$eval('[data-work-evidence-form] [name="summary"]',e=>e.value),'网络响应丢失的安全重试');
 await mobile.click('[data-work-evidence-form] [type="submit"]');
 await mobile.waitForFunction(()=>[...document.querySelectorAll('.miwa-work-evidence p')].filter(e=>e.textContent==='网络响应丢失的安全重试').length===1);
 const workId=new URLSearchParams(mobile.url().split('?')[1]).get('workId');
 const saved=await mobile.evaluate(async id=>(await fetch('/api/v1/work-home/'+id+'/execution')).json(),workId);assert.equal(saved.evidence.filter(e=>e.summary==='网络响应丢失的安全重试').length,1);
 await mobile.click('[data-step-id]:first-child [data-step-done]');await mobile.click('[data-step-id]:last-child [data-step-done]');
 await mobile.click('[data-work-plan-form] [type="submit"]');await mobile.waitForFunction(()=>document.querySelector('[data-work-plan-form] [data-save-status]')?.textContent.includes('已读取'));
 await mobile.click('[data-work-toggle="complete"]');await mobile.type('[name="resultSummary"]','隔离浏览器闭环验收完成，非真实业务成果');await mobile.click('[data-work-complete-form] [type="submit"]');
 await mobile.waitForFunction(()=>document.querySelector('[data-work-plan-form]')?.hasAttribute('data-readonly'));
 const overflow=await mobile.evaluate(()=>document.documentElement.scrollWidth>window.innerWidth+1);assert.equal(overflow,false);
 await mobile.screenshot({path:fileURLToPath(new URL('mobile.png',out)),fullPage:true});
 await desktop.screenshot({path:fileURLToPath(new URL('desktop.png',out)),fullPage:true});
 await mobile.click('[data-work-detail-close]');await mobile.click('[data-work-manual-create]');
 await mobile.evaluate(()=>{window.__p0OriginalStorageSet=window.Storage.prototype.setItem;window.Storage.prototype.setItem=()=>{throw new DOMException('quota','QuotaExceededError');};});
 await mobile.type('dialog[open] [name="content"]','隔离验证本地空间不足');
 assert(await mobile.$eval('dialog[open] [data-save-status]',e=>e.textContent.includes('本地草稿存储失败')));
 await mobile.click('dialog[open] [data-close]');
 await mobile.evaluate(()=>{window.Storage.prototype.setItem=window.__p0OriginalStorageSet;delete window.__p0OriginalStorageSet;});
 assert.equal(aiCalls,0);assert.deepEqual(errors,[]);assert.deepEqual(apiErrors,[]);
 console.log(JSON.stringify({passed:true,url,viewports:['390x844','1440x1000'],isolatedBrowserContexts:2,fullTextCharacters:original.length,lostResponseRetry:'one durable record',localQuotaFailure:'explicit warning',completion:'validated',aiCalls,errors,apiErrors,physicalMobile:false,production:false}));
 }
}finally{await browser.close();}
