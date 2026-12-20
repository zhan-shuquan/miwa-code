// Real selection page and shared presenters, 200 synthetic records matching the production count.
// Local-only HTTP fixture: no production data, employee permissions or ERP writes.
import assert from 'node:assert/strict';
import express from 'express';
import puppeteer from 'puppeteer-core';
import {once} from 'node:events';
import {fileURLToPath} from 'node:url';
import {execFileSync} from 'node:child_process';
const app=express();let mode='normal',baseline=false,imageDelay=25,images=0,active=0,maxActive=0;
const old=process.env.CI?'':execFileSync('git',['show','4d4ae6196afcfb7998ed7769cbb1eb0ff37aa790:apps/systems/aione/js/pages/selection-pool.js'],{encoding:'utf8'});
const records=Array.from({length:200},(_,i)=>({id:'load-test-'+i,title:'【合成性能验收】商品 '+i,selectionNo:'load'+i,owner:'86000',selector:'86000',ownerName:'合成86000',selectorName:'合成86000',status:'draft',claimState:'claimed',createdAt:'2026-12-20T00:00:00Z',stage:{code:'entering',label:'资料录入',nextAction:'录入'},data:{},source:{platform:'1688'},assets:[{id:'image-'+i}],version:1}));
app.get('/js/pages/selection-pool.js',(_q,r,next)=>baseline?r.type('js').send(old):next());
app.get('/fixture/bootstrap',(_q,r)=>setTimeout(()=>r.json({identity:{memberId:'86000'},permissions:{collect:true,assign:true,manage:true},people:[]}),500));
app.get('/fixture/details',(_q,r)=>setTimeout(()=>r.json({identity:{admin:false},preferences:{},fields:[]}),500));
app.get('/fixture/records',(q,r)=>{if(mode==='timeout')return;if(mode==='error')return r.status(503).json({message:'选品服务暂不可用'});const offset=Number(q.query.offset||0);setTimeout(()=>r.json({items:records.slice(offset,offset+100),total:records.length}),100);});
app.get('/fixture/image/:id',(q,r)=>{images++;active++;maxActive=Math.max(maxActive,active);let done=false;const finish=()=>{if(!done){done=true;active--;}};r.on('close',finish);setTimeout(()=>{if(r.destroyed)return;if(q.params.id==='load-test-0')r.status(500).end();else if(q.params.id==='load-test-1')r.type('image/png').send('broken');else r.type('image/svg+xml').send('<svg xmlns="http://www.w3.org/2000/svg" width="64" height="64"><rect width="64" height="64" fill="#cbd"/></svg>');},imageDelay);});
app.get('/harness',(_q,r)=>r.send('<!doctype html><meta charset="utf-8"><main></main>'));
app.use(express.static(fileURLToPath(new URL('../../',import.meta.url))));
const server=app.listen(0,'127.0.0.1');await once(server,'listening');const base='http://127.0.0.1:'+server.address().port;
const browser=await puppeteer.launch({executablePath:process.env.CHROME_PATH||(process.platform==='win32'?'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe':'/usr/bin/google-chrome'),headless:true,args:['--no-sandbox']});
const results={};
async function mount(page){
 await page.goto(base+'/harness');
 await page.evaluate(async()=>{
  const {initSelectionPool}=await import('/js/pages/selection-pool.js');
  const request=async(path,options={})=>{const r=await fetch(path,options);const data=await r.json();if(!r.ok)throw Error(data.message);return data;};
  window.started=performance.now();window.done=false;
  void initSelectionPool(document.querySelector('main'),{
   initialScope:'all',api:(path,method,body,options)=>request('/fixture'+path,options),workspaceApi:(_p,options)=>request('/fixture/details',options),
   imageUrl:async(path,options)=>{const id=decodeURIComponent(path.match(/records\/([^/]+)/)[1]);const r=await fetch('/fixture/image/'+id,options);if(!r.ok)throw Error('图片失败');return URL.createObjectURL(await r.blob());}
  }).then(()=>{window.done=true;window.elapsed=performance.now()-window.started;});
 });
}
try{
 let page=await browser.newPage();if(!process.env.CI){baseline=true;await mount(page);await page.waitForFunction(()=>window.done,{timeout:30000});results.beforeMs=Math.round(await page.evaluate(()=>window.elapsed));results.beforeImageRequests=images;}await page.close();
 baseline=false;images=0;maxActive=0;imageDelay=1800;page=await browser.newPage();const errors=[];page.on('pageerror',e=>errors.push(e.message));await mount(page);
 assert.equal(await page.$$eval('.miwa-business-flow',es=>es.length),2);assert.equal(await page.$$eval('nav button',es=>es.length),3);assert.equal(await page.$eval('h1',e=>e.textContent),'选品与录入');
 results.shellMs=Math.round(await page.evaluate(()=>performance.now()-window.started));
 await page.waitForSelector('article[data-object-id]');results.listMs=Math.round(await page.evaluate(()=>performance.now()-window.started));
 assert.equal(await page.$$eval('article[data-object-id]',es=>es.length),24);assert((await page.$eval('[data-selection-scope=all]',e=>e.textContent)).includes('200'));assert(images<=4);results.imageRequestsAtList=images;assert(results.listMs<1500);
 // Thumbnail settlement must not replace objects, input focus, or an open action menu.
 await page.evaluate(()=>{window.card=document.querySelector('article');window.card.dataset.preserved='yes';const menu=window.card.querySelector('details');if(menu)menu.open=true;});
 await page.waitForFunction(()=>document.querySelectorAll('.sp-image img').length>=3,{timeout:10000});
 assert(await page.evaluate(()=>window.card===document.querySelector('article')&&window.card.dataset.preserved==='yes'));
 assert.equal(await page.$eval('[data-object-id="load-test-0"] .sp-image',e=>e.textContent),'暂无图片');
 assert.equal(await page.$eval('[data-object-id="load-test-1"] .sp-image',e=>e.textContent),'暂无图片');
 assert(maxActive<=4);results.maxImageConcurrency=maxActive;
 await page.click('[data-selection-scope=pending]');assert.equal(await page.$$eval('article[data-object-id]',es=>es.length),0);await page.click('[data-selection-scope=all]');await page.waitForSelector('article[data-object-id]');assert.deepEqual(errors,[]);await page.close();
 mode='error';page=await browser.newPage();await mount(page);await page.waitForFunction(()=>document.querySelector('[data-pool-message]').textContent.includes('选品服务暂不可用'));assert.equal(await page.$$eval('.miwa-business-flow',es=>es.length),2);mode='normal';await page.click('[data-pool-message] button');await page.waitForSelector('article[data-object-id]');await page.close();
 mode='timeout';page=await browser.newPage();await mount(page);await page.waitForFunction(()=>document.querySelector('[data-pool-message]').textContent.includes('请求超时'),{timeout:23000});results.timeoutShown=true;assert(await page.$('[data-pool-message] button'));mode='normal';await page.click('[data-pool-message] button');await page.waitForSelector('article[data-object-id]');await page.close();
 results.pass=['200-record pagination/count','shell before bootstrap','list before images','bounded images','HTTP/decode placeholder','DOM preserved','scope switch','503 retry','20-second timeout retry'];console.log(JSON.stringify(results,null,2));
}finally{await browser.close();server.closeAllConnections();await new Promise(r=>server.close(r));}
