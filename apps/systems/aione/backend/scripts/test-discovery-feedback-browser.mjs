import assert from 'node:assert/strict';
import puppeteer from 'puppeteer-core';
import {spawn} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {operationResultSummary} from '../../js/components/action-toast.js';
assert.deepEqual(operationResultSummary([{saved:true,duplicate:true,id:null}]).existingIds,[]);
assert.equal(operationResultSummary([{saved:true},{saved:true,duplicate:true},{error:'实际错误'}]).message,'新增 1 条 · 重复 1 条 · 失败 1 条；实际错误');
const reuse=process.env.DISCOVERY_TEST_REUSE==='1',port=reuse?19430:19560,base='http://127.0.0.1:'+port;
let server;
if(!reuse){server=spawn(process.execPath,[fileURLToPath(new URL('./discovery-actions-preview.mjs',import.meta.url))],{env:{...process.env,DISCOVERY_PREVIEW_PORT:String(port)},stdio:'ignore'});}
let browser;
try{
for(let i=0;i<100;i++){try{if((await fetch(base+'/__preview/identity')).ok)break;}catch{}if(i===99)throw Error('Isolated preview not ready');await new Promise(r=>setTimeout(r,200));}
browser=await puppeteer.launch({executablePath:process.env.CHROME_PATH||'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',headless:true,args:['--no-sandbox']});
 const page=await browser.newPage();await page.setViewport({width:1440,height:1000});await page.goto(base+'/__preview/as/86000');await page.waitForSelector('article[data-object-id]');
 const url='https://detail.1688.com/offer/777'+Date.now()+'.html';
 const submit=async text=>{await page.locator('[data-add]').click();await page.type('dialog[open] textarea',text);await page.locator('dialog[open] form button').click();};
 const toast=async text=>{await page.waitForFunction(t=>document.querySelector('.miwa-action-toast')?.textContent.includes(t),{},text);};
 const count=()=>page.evaluate(async()=>((await(await fetch('/api/v1/discovery/workspace/sources')).json()).records.length));
 const initial=await count();await submit(url);await toast('已新增 1 条');assert.equal(await count(),initial+1);
 await submit(url);await toast('该商品已存在，未重复添加');assert.equal(await count(),initial+1);
 await page.locator('.miwa-action-toast button').click();await page.waitForSelector('dialog[open] dl');assert((await page.$eval('dialog[open] dl',e=>e.innerText)).includes(url));await page.locator('dialog[open] [data-close]').click();
 await submit(url+'\n'+url.replace('777','778')+'\nhttp://127.0.0.1/private');await toast('新增 1 条 · 重复 1 条 · 失败 1 条');assert.equal(await count(),initial+2);assert(await page.$('dialog[open] .miwa-action-toast'));assert((await page.$eval('dialog[open] [role=status]',e=>e.textContent)).includes('失败 1 条'));
 await page.locator('dialog[open] [data-close]').click();
 // Fail only this isolated browser request. Do not touch services or other browser sessions.
 let fail=true;const keys=[];await page.setRequestInterception(true);page.on('request',req=>{if(req.method()==='POST'&&req.url().endsWith('/sources')){keys.push(req.headers()['idempotency-key']);if(fail){fail=false;return req.abort('failed');}}return req.continue();});
 await submit(url.replace('777','779'));await toast('网络连接失败');await page.locator('dialog[open] .miwa-action-toast button').click();await toast('已新增 1 条');assert.equal(keys.length,2);assert.equal(keys[0],keys[1]);assert.equal(await count(),initial+3);
 // Hidden IDs never create a view action; service remains responsible for access checks.
 await page.evaluate(async()=>{const {showOperationFeedback}=await import('/js/components/action-toast.js');showOperationFeedback({results:[{saved:true,duplicate:true,id:null}],onView:()=>{throw Error('must not run');}});});assert.equal(await page.$$eval('.miwa-action-toast button',es=>es.length),0);
 console.log('PASS: real isolated add/duplicate/mixed batch, unchanged duplicate count, authorized detail, modal feedback, network retry preserves key, inaccessible ID has no view action');
}finally{await browser?.close();if(server){server.kill('SIGTERM');await new Promise(r=>{server.once('exit',r);setTimeout(r,5000);});}}
