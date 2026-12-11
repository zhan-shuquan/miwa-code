// Production-shaped routing and employee authorization, exclusively local test DBs.
import assert from 'node:assert/strict';
import express from 'express';
import pg from 'pg';
import ExcelJS from 'exceljs';
import {Readable} from 'node:stream';
import puppeteer from 'puppeteer-core';
import {fileURLToPath} from 'node:url';
import {activationFixture} from './activation-test-fixture.mjs';
import {createEmployeeAuthHttp} from '../src/http/employee-auth.js';
import {hashPassword} from '../src/auth/password-credentials.js';
import {createSelectionWorkspaceRouter} from '../src/routes/selection-workspace.js';
import {selectionRuntime} from '../src/services/selection-runtime.js';
const fixture=await activationFixture({schema:'test_release_auth_'+crypto.randomUUID().replaceAll('-','')});
const pool=new pg.Pool({connectionString:'postgres://aione_test:isolated-local-test-only@127.0.0.1:15432/aione_selection',options:'-c search_path=test_selection_e2e_20261210'});
const target=(await pool.query('SELECT current_database() db,current_user role,current_schema() schema')).rows[0];
assert.deepEqual(target,{db:'aione_selection',role:'aione_test',schema:'test_selection_e2e_20261210'});
const prior=(await pool.query("SELECT key,value FROM selection_workspace_config WHERE key IN ('erp-employees','pool-grants')")).rows;
const password='Isolated release test password 2026!';
let browser,server;
try {
  for(const id of ['86000','86001']){
    await fixture.pool.query("INSERT INTO people(id,display_name,status,metadata) VALUES($1,$2,'active','{}')",[id,'隔离上线验收'+id]);
    await pool.query('INSERT INTO people(id,display_name) VALUES($1,$2) ON CONFLICT(id) DO NOTHING',[id,'隔离上线验收'+id]);
    fixture.employees.push({memberId:id,employeeId:'TEST-'+id,name:'隔离上线验收'+id,status:'Active',loginEnabled:true,prefix:id==='86000'?'qat':'qbt',businessPermissions:{research:true,collect:true,manage:false},loginEmailVerified:true,loginEmail:id+'@example.invalid'});
    await fixture.pool.query('INSERT INTO aione_auth_credentials(person_id,password_hash,must_change,activated_at) VALUES($1,$2,false,now())',[id,await hashPassword(password)]);
  }
  await fixture.sync();
  for(const row of (await fixture.pool.query("SELECT key,value FROM selection_workspace_config WHERE key IN ('erp-employees','pool-grants')")).rows)
    await pool.query('INSERT INTO selection_workspace_config(key,value) VALUES($1,$2) ON CONFLICT(key) DO UPDATE SET value=EXCLUDED.value',[row.key,row.value]);
  const app=express();app.use(express.json());server=app.listen(0,'127.0.0.1');await new Promise(r=>server.once('listening',r));const origin='http://127.0.0.1:'+server.address().port;
  const auth=createEmployeeAuthHttp(fixture.pool,{origins:[origin]});app.use('/api/v1/auth',auth.router);app.use(auth.authenticate);
  app.get('/api/v1/selection-runtime',(_q,r)=>r.json(selectionRuntime({AIONE_SELECTION_RELEASE_MODE:'production',AIONE_EMPLOYEE_AUTH_ENABLED:'true',AIONE_SELECTION_WORKSPACE_ENABLED:'true'})));
  app.use('/api/v1/selection-workspace',createSelectionWorkspaceRouter(pool,{costUrl:'http://127.0.0.1:8755',formalItemIntake:false,allowRemoteFetch:false,allowReportSync:false}));
  app.get('/api/v1/discovery/workspace/mode',(_q,r)=>r.json({enabled:true}));
  app.use(express.static(fileURLToPath(new URL('../../',import.meta.url))));
  const login=async account=>{const r=await fetch(origin+'/api/v1/auth/login',{method:'POST',headers:{origin,'x-aione-request':'1','content-type':'application/json'},body:JSON.stringify({account,password})});assert.equal(r.status,200);return r.headers.get('set-cookie').split(';')[0];};
  assert.equal((await fetch(origin+'/api/v1/selection-runtime')).status,401);
  const cookie=await login('86001'),ownerCookie=await login('86000');
  const longId='9902026121186009', exactName='000123456789012345678901234567890';
  const sourceUrl=`https://detail.1688.com/offer/${longId}.html`;
  const csvBytes=Buffer.from(`item_name,sourceUrl,custom_单个采购价\n${exactName},${sourceUrl},12.50`);
  const imported=await fetch(origin+'/api/v1/selection-workspace/import',{method:'POST',headers:{cookie,origin,'x-aione-request':'1','content-type':'application/json'},body:JSON.stringify({filename:'long-id.csv',base64:csvBytes.toString('base64'),commit:true})});
  assert.equal(imported.status,200);const importResult=await imported.json();assert.deepEqual(importResult.errors,[]);assert.equal(importResult.ok,true);
  const importedId=importResult.items[0].id;
  const stored=(await pool.query('SELECT selection_workspace FROM product_opportunities WHERE id=$1',[importedId])).rows[0].selection_workspace.data;
  assert.equal(stored.item_name,exactName);assert.equal(stored.sourceUrl,sourceUrl);assert.equal(stored.custom_单个采购价,12.5);
  for(const format of ['csv','xlsx']) {
    const response=await fetch(origin+'/api/v1/selection-workspace/export?format='+format+'&q='+exactName,{headers:{cookie}});assert.equal(response.status,200);
    const bytes=Buffer.from(await response.arrayBuffer()), exported=new ExcelJS.Workbook();
    if(format==='csv')await exported.csv.read(Readable.from([bytes]),{map:value=>value});else await exported.xlsx.load(bytes);
    const table=exported.worksheets[0],headers=table.getRow(1).values;
    const match=table.getRows(2,table.rowCount-1).find(r=>r.getCell(headers.indexOf('选品ID')).value===importedId);assert.ok(match);
    assert.equal(match.getCell(headers.indexOf('item_name')).value,exactName);
    assert.equal(match.getCell(headers.indexOf('sourceUrl')).value,sourceUrl);
  }
  console.log('PASS: authenticated CSV import -> PostgreSQL exact text -> actual CSV and XLSX export endpoints');
  browser=await puppeteer.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe',headless:true,args:['--no-sandbox']});
  const page=await browser.newPage();const wrong=[];
  await page.setRequestInterception(true);page.on('request',r=>{if(r.url().includes('/selection-candidate')){wrong.push(r.url());return r.abort();}if(!r.url().startsWith(origin)&&!r.url().startsWith('data:')&&!r.url().startsWith('blob:'))return r.abort();r.continue();});
  await page.setCookie({name:'__Host-aione-session',value:cookie.split('=')[1],url:origin,secure:true,httpOnly:true,path:'/'});
  await page.goto(origin+'/preview/workspace-v11/index.html#/product-home?view=entry&scope=all');await page.waitForSelector('[data-new]');assert.equal(await page.$('a[href="/preview"]'),null,'employee session must not expose test identity switch');await page.click('[data-new]');await page.waitForSelector('[data-save]');
  const title='隔离正式路由86001-'+Date.now();await page.$eval('[data-field="item_name"]',(e,v)=>{e.value=v;e.dispatchEvent(new Event('input',{bubbles:true}));},title);await page.click('[data-save]');await page.waitForFunction(()=>location.hash.includes('id='));
  const id=await page.evaluate(()=>new URLSearchParams(location.hash.split('?')[1]).get('id'));assert.equal((await pool.query('SELECT owner_person_id FROM product_opportunities WHERE id=$1',[id])).rows[0].owner_person_id,'86001');
  await page.reload();await page.waitForSelector('[data-save]');assert.equal(await page.$eval('[data-field="item_name"]',e=>e.value),title);assert.equal(await page.$('[data-selection-host] .pw-notice'),null);assert(await page.$eval('[data-submit]',e=>e.disabled));assert.equal(wrong.length,0);
  const endpoint=origin+'/api/v1/selection-workspace/records/'+encodeURIComponent(id);
  const other=await fetch(endpoint,{headers:{cookie:ownerCookie,'x-aione-person-id':'86001'}});assert([403,404].includes(other.status),'other employee must not read private record: '+other.status);
  await auth.service.logout(cookie.split('=')[1]);assert.equal((await fetch(endpoint,{headers:{cookie}})).status,401);
  console.log(JSON.stringify({passed:true,id,checks:['production-shaped original page uses canonical service, never candidate','86001 real session saves owner86001 and refreshes','86000 cannot spoof employee header to read private record','ERP finalization stays disabled','session revocation blocks access'],environment:'local isolated databases only'}));
}finally{
  if(browser)await browser.close();if(server)await new Promise(r=>server.close(r));
  for(const row of prior)await pool.query('UPDATE selection_workspace_config SET value=$2 WHERE key=$1',[row.key,row.value]);
  await pool.end();await fixture.pool.end();
}
