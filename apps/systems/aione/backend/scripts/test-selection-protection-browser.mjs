import assert from 'node:assert/strict';
import puppeteer from 'puppeteer-core';
import {execFileSync} from 'node:child_process';
import {mkdir} from 'node:fs/promises';
import path from 'node:path';
const base=process.env.SELECTION_PREVIEW_URL||'http://127.0.0.1:8782',output=process.env.PREVIEW_EVIDENCE_DIR;
if(output)await mkdir(output,{recursive:true});
const browser=await puppeteer.launch({executablePath:'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',headless:true,args:['--no-sandbox']}),errors=[];
try{
 const page=await browser.newPage();await page.setViewport({width:1440,height:1000});page.on('pageerror',e=>errors.push(e.message));page.on('dialog',d=>d.accept());
 const shot=async name=>{if(output)await page.screenshot({path:path.join(output,name+'.png'),fullPage:!['grouped-menu','representative-enlarged'].includes(name)});};
 const overrides=new Map();for(const f of ['js/pages/selection-pool.js','js/pages/selection-workspace.js','js/components/business-workspace-header.js','js/components/object-action-controls.js','js/components/object-interactions.js','css/pages/selection-workspace.css','css/components/level2-components.css'])overrides.set('/'+f,execFileSync('git',['show','6ab15f0bec65ebc2b13d5208a29a1082cfc77a41:apps/systems/aione/'+f],{encoding:'utf8',maxBuffer:2000000}));
 await page.setRequestInterception(true);page.on('request',r=>{const p=new URL(r.url()).pathname,b=overrides.get(p);if(b)r.respond({status:200,contentType:p.endsWith('.css')?'text/css':'text/javascript',body:b});else r.continue();});
 await page.goto(base+'/__preview/as/86000');await page.waitForSelector('article[data-object-id]');await page.click('[data-selection-scope=all]');await page.select('[data-card-column-switch]','4');await shot('collection-before');
 await page.goto(base+'/#/product-home?view=entry&id=assignment-test-7');await page.waitForSelector('.sw-image-open img');await shot('workspace-before');
 overrides.clear();await page.reload();await page.waitForSelector('[data-workspace-image] img');
 assert.equal(await page.$eval('[data-workspace-image] img',e=>e.src),await page.$eval('.sw-image-open img',e=>e.src));
 const fields=()=>page.evaluate(()=>[...document.querySelectorAll('[data-field]')].map(e=>[e.dataset.field,e.value,e.type,e.readOnly]));const before=await fields();
 for(const tab of ['entry','specifications','profit','market','sample']){await page.click('[data-workspace-tab='+tab+']');assert(await page.$eval('[data-workspace-image]',e=>e.getBoundingClientRect().height>0));assert(await page.$eval('[data-workspace-status]',e=>!!e.closest('header')));}
 assert.deepEqual(await fields(),before);await page.click('[data-workspace-tab=entry]');await shot('workspace-after');
 await page.click('.sw-workspace-representative');await page.waitForSelector('dialog.sw-image-dialog[open]');await shot('representative-enlarged');await page.click('dialog.sw-image-dialog button');
 const assets=await page.evaluate(async()=>{const r=await fetch('/api/v1/selection-workspace/records/assignment-test-7').then(r=>r.json());return Promise.all(r.assets.map(async a=>{const bytes=new Uint8Array(await fetch('/api/v1/selection-workspace/records/assignment-test-7/assets/'+a.id).then(r=>r.arrayBuffer()));return {filename:a.filename,base64:btoa(String.fromCharCode(...bytes))};}));});
 try{await page.click('[data-remove-product]');await page.waitForFunction(()=>document.querySelector('[data-workspace-image]').hidden);}
 finally{await page.evaluate(async assets=>{const {aioneApi}=await import('/js/services/aione-api-client.js');for(const asset of assets)await aioneApi('/api/v1/selection-workspace/records/assignment-test-7/assets',{method:'POST',body:JSON.stringify(asset)});},assets);}
 await page.reload();await page.waitForSelector('[data-workspace-image] img');
 await page.goto(base+'/#/product-home?view=entry&scope=all');await page.waitForSelector('article[data-object-id]');assert.equal(await page.$$eval('.miwa-flow-children [data-flow-key]',es=>es.length),3);
 await page.click('[data-flow-key=decision]');await page.waitForSelector('[data-object-id="assignment-test-9"]');assert.equal(await page.$$eval('article[data-object-id]',es=>es.length),1);await page.click('[data-flow-key=decision]');
 for(const width of [1440,1100,900])for(const cols of ['4','6','8']){await page.setViewport({width,height:1000});await page.select('[data-card-column-switch]',cols);await new Promise(r=>setTimeout(r,100));const result=await page.$$eval('article[data-object-id]',cards=>cards.map(card=>{const footer=card.querySelector('footer'),rect=footer.getBoundingClientRect();return {id:card.dataset.objectId,menus:card.querySelectorAll('.miwa-object-actions-menu').length,overflow:[...footer.querySelectorAll('button,a,summary')].filter(e=>{const r=e.getBoundingClientRect();return r.width>0&&(r.left<rect.left-1||r.right>rect.right+1);}).map(e=>e.outerHTML)};}));assert(result.every(r=>r.menus===1&&!r.overflow.length),JSON.stringify({width,cols,result}));}
 await page.setViewport({width:1440,height:1000});await page.select('[data-card-column-switch]','4');await shot('collection-after');
 const card='[data-object-id="assignment-test-7"]';assert.equal((await page.$$(card+' [data-interaction=copy]')).length,1);await page.click(card+' .miwa-object-actions-menu summary');await page.waitForSelector(card+' .miwa-object-actions-menu[open]');await shot('grouped-menu');
 assert(await page.$(card+' [data-action-group=business]'));assert(await page.$(card+' [data-action-group=interaction]'));await page.click(card+' [data-interaction=share]');await page.waitForSelector('dialog textarea[name=body]');await page.click('dialog [data-close]');
 await page.waitForFunction(()=>!document.querySelector('dialog'));await page.evaluate(()=>window.scrollTo(0,0));await page.click('[data-workspace-view=list]');await page.waitForSelector('tr[data-object-id]');assert((await page.$$eval('tr[data-object-id]',rs=>rs.map(r=>r.querySelectorAll('.miwa-object-actions-menu').length))).every(n=>n===1));
 if(!await page.$('tr'+card+' [data-interaction=follow][aria-pressed=true]'))await page.click('tr'+card+' [data-interaction=follow]');await page.waitForSelector('tr'+card+' [data-interaction=follow][aria-pressed=true]');await shot('list-after');assert.deepEqual(errors,[]);
 console.log('PASS actual before/after branch evidence; five tabs/header protected; synchronized image/enlargement/delete/restore; three phase groups; one menu; 4/6/8 columns at 1440/1100/900; list interaction; no JS errors.');
}catch(e){console.error('BROWSER ERRORS',errors);for(const page of await browser.pages()){console.error('PAGE',page.url(),await page.evaluate(()=>document.body.innerText.slice(-2000)));if(output)await page.screenshot({path:path.join(output,'failure.png')});}throw e;}finally{await browser.close();}
