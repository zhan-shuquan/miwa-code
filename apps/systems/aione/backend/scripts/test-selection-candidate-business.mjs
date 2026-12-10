import assert from 'node:assert/strict';
import express from 'express';
import pg from 'pg';
import puppeteer from 'puppeteer-core';
import {fileURLToPath} from 'node:url';
import {writeFile} from 'node:fs/promises';
import {activationFixture} from './activation-test-fixture.mjs';
import {createEmployeeAuthHttp} from '../src/http/employee-auth.js';
import {hashPassword} from '../src/auth/password-credentials.js';
import {createSelectionCandidate} from '../src/http/selection-candidate.js';
const fixture=await activationFixture({schema:'test_candidate_auth_'+crypto.randomUUID().replaceAll('-','')});
const candidate=new pg.Pool({connectionString:'postgres://aione_test:isolated-local-test-only@127.0.0.1:15432/aione_selection',options:'-c search_path=test_selection_e2e_20261210'});
const password='Isolated candidate test password 2026!';
for(const id of ['86000','86001']){
 await fixture.pool.query("INSERT INTO people(id,display_name,status,metadata) VALUES($1,$2,'active','{}')",[id,'隔离身份'+id]);
 fixture.employees.push({memberId:id,employeeId:'TEST-'+id,name:'隔离身份'+id,status:'Active',loginEnabled:true,prefix:'qat',businessPermissions:{research:true,collect:true},loginEmailVerified:true,loginEmail:id+'@example.invalid'});
 await fixture.pool.query('INSERT INTO aione_auth_credentials(person_id,password_hash,must_change,activated_at) VALUES($1,$2,false,now())',[id,await hashPassword(password)]);
}await fixture.sync();
const app=express();app.use(express.json({limit:'8mb'}));const server=app.listen(0,'127.0.0.1');await new Promise(r=>server.once('listening',r));const origin='http://127.0.0.1:'+server.address().port;
const auth=createEmployeeAuthHttp(fixture.pool,{origins:[origin]});app.use('/api/v1/auth',auth.router);
app.use('/api/v1/selection-candidate',createSelectionCandidate(candidate,auth.service,{origin,expectedDatabase:'aione_selection',expectedRole:'aione_test',expectedSchema:'test_selection_e2e_20261210',costUrl:'http://127.0.0.1:8755'}));
app.get('/api/v1/discovery/workspace/mode',(_q,r)=>r.json({enabled:true}));
app.use(express.static(fileURLToPath(new URL('../../',import.meta.url))));
const login=async account=>{const r=await fetch(origin+'/api/v1/auth/login',{method:'POST',headers:{origin,'x-aione-request':'1','content-type':'application/json'},body:JSON.stringify({account,password})});assert.equal(r.status,200,await r.text());return r.headers.get('set-cookie').split(';')[0];};
let browser;const checks=[];
try{
 const cookie=await login('86000'),other=await login('86001');const endpoint='/api/v1/selection-candidate';
 assert.equal((await fetch(origin+endpoint+'/mode')).status,401);
 assert.equal((await fetch(origin+endpoint+'/mode',{headers:{cookie:other,'x-aione-person-id':'86000'}})).status,403);
 assert.equal((await fetch(origin+endpoint+'/mode',{headers:{cookie}})).status,200);checks.push('real auth service: anonymous401, other member403, authenticated86000 accepted');
 for(const p of ['/connector/claim','/confirmation-check','/batch'])assert.equal((await fetch(origin+endpoint+p,{method:'POST',headers:{cookie,origin,'x-aione-request':'1','content-type':'application/json'},body:JSON.stringify({action:'submit'})})).status,403);
 assert.equal((await fetch(origin+endpoint+'/records',{method:'POST',headers:{cookie,'content-type':'application/json'},body:'{}'})).status,403);checks.push('server rejects ERP, connector, confirmation and CSRF');
 browser=await puppeteer.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe',headless:true,args:['--no-sandbox']});const page=await browser.newPage();page.on('dialog',async d=>{console.log('DIALOG',d.type(),d.message());await d.accept();});await page.setViewport({width:1440,height:1000});const unsafe=[],errors=[];
 await page.setRequestInterception(true);page.on('request',r=>{if(r.url().includes('/api/v1/selection-workspace')){unsafe.push(r.url());return r.abort();}if(!r.url().startsWith(origin)&&!r.url().startsWith('data:')&&!r.url().startsWith('blob:'))return r.abort();r.continue();});page.on('pageerror',e=>errors.push(e.message));page.on('response',async r=>{if(r.status()>=400&&r.url().includes('/api/'))console.log('HTTP',r.status(),r.url(),await r.text().catch(()=>'<response body unavailable>'));});
 await page.setCookie({name:'__Host-aione-session',value:cookie.split('=')[1],url:origin,secure:true,httpOnly:true,path:'/'});
 await page.goto(origin+'/preview/workspace-v11/index.html#/product-home?view=entry&scope=all');await page.waitForSelector('[data-new]');await page.click('[data-new]');await page.waitForSelector('[data-save]',{timeout:8000}).catch(async e=>{console.log('PAGE',page.url(),await page.$eval('#app-main-host',e=>e.innerText));throw e;});
 const title='候选会话隔离保存-'+Date.now();await page.$eval('[data-field="item_name"]',(e,v)=>{e.value=v;e.dispatchEvent(new Event('input',{bubbles:true}));},title);await page.click('[data-save]');await page.waitForFunction(()=>location.hash.includes('id='),{timeout:8000}).catch(async e=>{console.log((await page.$eval('body',e=>e.innerText)).slice(-2000));throw e;});
 const id=await page.evaluate(()=>new URLSearchParams(location.hash.split('?')[1]).get('id'));const saved=(await candidate.query('SELECT owner_person_id,selection_workspace FROM product_opportunities WHERE id=$1',[id])).rows[0];assert.equal(saved.owner_person_id,'86000');assert.equal(saved.selection_workspace.data.item_name,title);
 await page.reload();await page.waitForSelector('[data-save]',{timeout:8000}).catch(async e=>{console.log('PAGE',page.url(),await page.$eval('#app-main-host',e=>e.innerText));throw e;});assert.equal(await page.$eval('[data-field="item_name"]',e=>e.value),title);assert(await page.$eval('[data-submit]',e=>e.disabled));checks.push('original AIONE shell: new draft, database save owner86000, full refresh, ERP button disabled');
 assert.equal((await candidate.query("SELECT to_regclass('test_selection_e2e_20261210.aione_auth_credentials') AS t")).rows[0].t,null);checks.push('no password/session tables copied to candidate store');

 await page.goto(origin+'/preview/workspace-v11/index.html#/product-home?view=entry&scope=pool');
 await page.waitForSelector('[data-share]');
 // Provide an unchanged original 1688 workbook; never commit employee source files.
 const workbook=process.env.AIONE_1688_TEST_WORKBOOK || 'preview-evidence/1688-original.xlsx';

 await (await page.$('[data-import-file]')).uploadFile(workbook);

 await page.waitForFunction(()=>document.querySelector('[data-intake-summary]').textContent.includes('.xlsx'));

 const importing=page.waitForResponse(r=>r.url().endsWith('/pool/collect')&&r.request().method()==='POST');await page.click('[data-collect]');
 const imported=await importing;assert.equal(imported.status(),201);const importedItems=(await imported.json()).items;assert(importedItems.length>0);assert(importedItems.every(i=>['created','duplicate'].includes(i.state)),JSON.stringify(importedItems));
 checks.push('original pool file picker imports unmodified real 1688 XLSX through shared collector');
 await page.waitForFunction(()=>document.querySelector('[data-import-file]').value==='');
 await page.waitForFunction(()=>!document.querySelector('[data-collect]').disabled);
 const share='候选选品认领-'+Date.now()+' https://detail.1688.com/offer/'+Date.now()+'.html';
 await page.type('[data-share]',share);
 const collected=page.waitForResponse(r=>r.url().endsWith('/pool/collect')&&r.request().method()==='POST');
 await page.click('[data-collect]');const collectResponse=await collected;assert.equal(collectResponse.status(),201,await collectResponse.clone?.()?.text?.());
 const item=(await collectResponse.json()).items.find(x=>x.state==='created');assert(item);
 await page.type('[data-query]',item.selectionNo);
 await page.waitForSelector('[data-action="claim"][data-id="'+item.id+'"]');
 const claimed=page.waitForResponse(r=>r.url().endsWith('/pool/action'));
 await page.click('[data-action="claim"][data-id="'+item.id+'"]');assert.equal((await claimed).status(),200);
 await page.waitForSelector('[data-action="claim"][data-id="'+item.id+'"]',{hidden:true});
 const mineResponse=page.waitForResponse(r=>r.url().includes('/pool/records?')&&r.url().includes('scope=mine'));
 await page.click('[data-scope="mine"]');await page.screenshot({path:'preview-evidence/pool-mine.png'});assert.equal((await mineResponse).status(),200);
 await page.waitForSelector('a.sw-code-link[href*="'+encodeURIComponent(item.id)+'"]');
 await page.click('a.sw-code-link[href*="'+encodeURIComponent(item.id)+'"]');
 await page.waitForSelector('[data-save]');
 const poolRow=async()=>(await candidate.query('SELECT * FROM product_opportunities WHERE id=$1',[item.id])).rows[0];
 let poolSaved=await poolRow();assert.equal(poolSaved.owner_person_id,'86000');assert.equal(poolSaved.selection_no,item.selectionNo);
 checks.push('original pool UI collect and claim: same selection ID/number, owner86000');
 const costFields={item_name:'完整链路隔离样品',custom_商品长标题中文:'完整链路隔离样品',custom_单个采购价:4.7,custom_单个净重g:68,custom_套装数量:1,stock_uom:'Nos',custom_国际物流方式:'空运直发（普货）',custom_中国包装方式:'原装',custom_日本包装物:'A4信封',custom_日本发货尺寸:'3cm厚',custom_实际售价:1980};
 await page.evaluate(values=>{for(const [k,v]of Object.entries(values)){const e=document.querySelector('[data-field="'+k+'"]');if(!e)throw Error('Missing '+k);e.value=v;e.dispatchEvent(new Event('input',{bubbles:true}));e.dispatchEvent(new Event('change',{bubbles:true}));}},costFields);
 await page.click('[data-workspace-tab="specifications"]');await page.click('[data-add-row]');
 await page.$eval('[data-spec-row="0"][data-key="cost"]',e=>{e.value='4.7';e.dispatchEvent(new Event('input',{bubbles:true}));});
 const savedProduct=page.waitForResponse(r=>r.url().includes('/records/')&&r.request().method()==='PATCH');await page.click('[data-save]');assert.equal((await savedProduct).status(),200);
 poolSaved=await poolRow();assert.equal(poolSaved.selection_workspace.data.skus.length,1);assert.equal(Number(poolSaved.selection_workspace.data.skus[0].cost),4.7);assert(Object.keys(poolSaved.selection_workspace.pricing.results||{}).length>0);
 checks.push('original product/SKU editors and local reviewed cost runner persist SKU and calculated results in same record');
 await page.click('[data-workspace-tab="market"]');
 await page.waitForSelector('[name="market-required"][value="true"]',{visible:true});
 await page.click('[name="market-required"][value="true"]');
 await page.click('[data-market-panel] [data-expand]');
 await page.$eval('[data-assess="market.keyword"]',e=>{e.value='隔离市场关键词';e.dispatchEvent(new Event('input',{bubbles:true}));});
 await page.click('[data-add-competitor]');
 await page.click('[data-competitor-row] [data-detail]');
 await page.$eval('[data-detail-row] [data-cell="url"]',e=>{e.value='https://example.invalid/competitor';e.dispatchEvent(new Event('input',{bubbles:true}));});
 await page.$eval('[data-competitor-row] [data-cell="price"]',e=>{e.value='1980';e.dispatchEvent(new Event('input',{bubbles:true}));});
 await page.select('[data-assess="market.recommendation"]','推荐选品');
 await page.$eval('[data-assess="rationale"]',e=>{e.value='隔离验收：市场、成本和样品证据检查';e.dispatchEvent(new Event('input',{bubbles:true}));});
 const saveAssessment=async()=>{const response=page.waitForResponse(r=>r.url().endsWith('/assessments')&&r.request().method()==='PUT');await page.click('[data-save]');const r=await response;assert.equal(r.status(),200,await r.text());};
 await saveAssessment();await page.reload();await page.waitForSelector('[data-save]');await page.click('[data-workspace-tab="market"]');
 await page.waitForSelector('[data-assess="market.keyword"]');assert.equal(await page.$eval('[data-assess="market.keyword"]',e=>e.value),'隔离市场关键词');
 poolSaved=await poolRow();assert.equal(poolSaved.selection_workspace.assessments.market.competitors[0].price,1980);
 checks.push('original market UI: required, keyword, competitor price saved in same object and survives refresh');
 await page.click('[data-workspace-tab="sample"]');await page.click('[name="sample-required"][value="true"]');await page.click('[data-sample-panel] [data-expand]');
 await page.$eval('[data-assess="sample.purchaseDate"]',e=>{e.value='2026-12-09';e.dispatchEvent(new Event('input',{bubbles:true}));e.dispatchEvent(new Event('change',{bubbles:true}));});
 await page.$eval('[data-assess="sample.arrivalDate"]',e=>{e.value='2026-12-10';e.dispatchEvent(new Event('input',{bubbles:true}));e.dispatchEvent(new Event('change',{bubbles:true}));});
 await page.$eval('[data-assess="sample.weight"]',e=>{e.value='70';e.dispatchEvent(new Event('input',{bubbles:true}));});
 await page.select('[data-assess="sample.result"]','通过');
 await saveAssessment();await page.reload();await page.waitForSelector('[data-save]');await page.click('[data-workspace-tab="sample"]');
 poolSaved=await poolRow();assert.equal(poolSaved.selection_workspace.assessments.sample.arrivalDate,'2026-12-10');assert.equal(poolSaved.selection_workspace.assessments.sample.purchase,'已到货');
 assert.equal(poolSaved.selection_no,item.selectionNo);assert.equal(poolSaved.owner_person_id,'86000');
 checks.push('original sample UI: purchase and arrival lifecycle saved, refreshed, same object/person/number');
 assert.equal(poolSaved.selection_workspace.assessments.sample.result,'通过');assert.equal(poolSaved.selection_workspace.assessments.sample.weight,70);
 const finalRecord=await fetch(origin+endpoint+'/records/'+encodeURIComponent(item.id),{headers:{cookie}}).then(r=>r.json());
 for(const kind of ['market','sample']){const r=await fetch(origin+endpoint+'/records/'+encodeURIComponent(item.id)+'/'+kind+'-report',{method:'POST',headers:{cookie,origin,'x-aione-request':'1','content-type':'application/json'},body:JSON.stringify({format:'html',version:finalRecord.version})});assert.equal(r.status,200,await r.clone().text());assert((await r.json()).html.includes(item.selectionNo));}
 assert.equal(Number((await candidate.query('SELECT count(*) n FROM selection_erp_jobs WHERE selection_id=$1',[item.id])).rows[0].n),0);
 assert.equal(Number((await candidate.query('SELECT count(*) n FROM selection_erp_commands WHERE selection_id=$1',[item.id])).rows[0].n),0);
 checks.push('market and sample reports reference same selection; zero ERP commands/jobs for this chain');


 for(const format of ['csv','xlsx']){const r=await fetch(origin+endpoint+'/export?format='+format,{headers:{cookie}});assert.equal(r.status,200);assert((await r.arrayBuffer()).byteLength>100);}
 for(const action of ['archive','restore']){const record=await poolRow();const r=await fetch(origin+endpoint+'/batch',{method:'POST',headers:{cookie,origin,'x-aione-request':'1','content-type':'application/json'},body:JSON.stringify({action,items:[{id:item.id,version:record.record_version}]})});assert.equal(r.status,200,await r.text());assert.equal(Boolean((await poolRow()).archived_at),action==='archive');}
 checks.push('existing CSV/XLSX exports and versioned batch archive/restore persist in isolated database');
 await auth.service.revokeAll({personId:'86000',actor:'isolated-test'});assert.equal((await fetch(origin+endpoint+'/records',{headers:{cookie}})).status,401);checks.push('canonical session revocation immediately blocks candidate');
 assert.deepEqual(unsafe,[]);assert.deepEqual(errors,[]);await writeFile('preview-evidence/selection-candidate-business.json',JSON.stringify({checks,id,unsafe,errors,identity:'synthetic 86000 in disposable auth schema; not production operator login',published:false},null,2));console.log(JSON.stringify({checks,id}));
}catch(error){console.error(error);for(const p of await browser?.pages()||[])console.log("FAIL PAGE",p.url(),(await p.$eval("body",e=>e.innerText)).slice(-2500));throw error;}finally{await browser?.close();server.closeAllConnections();await new Promise(r=>server.close(r));await fixture.pool.end();await candidate.end();}
