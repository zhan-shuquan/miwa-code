// Original permission dialog, real HTTP authentication and isolated PostgreSQL.
import assert from 'node:assert/strict';
import express from 'express';
import puppeteer from 'puppeteer-core';
import {fileURLToPath} from 'node:url';
import {activationFixture} from './activation-test-fixture.mjs';
import {hashPassword} from '../src/auth/password-credentials.js';
import {createEmployeeAuthHttp} from '../src/http/employee-auth.js';
import {createEmployeePermissionWriteback} from '../src/services/employee-permission-writeback.js';
const fixture=await activationFixture({schema:'test_permission_'+crypto.randomUUID().replaceAll('-','')});
let server,browser;
try{
 const zero={research:true,collect:true,assign:false,manage:false,manageGrants:false};
 for(const id of ['TEST-MANAGER','TEST-STAFF','TEST-RESERVED']){
  await fixture.pool.query("INSERT INTO people(id,display_name,status,metadata) VALUES($1,$1,'active','{}')",[id]);
  fixture.employees.push({memberId:id,employeeId:'ERP-'+id,name:id,version:'initial',status:'Active',loginEnabled:true,loginEmailVerified:true,loginEmail:id.toLowerCase()+'@example.invalid',businessPermissions:{...zero,manageGrants:id==='TEST-MANAGER'}});
  if(id!=='TEST-RESERVED')await fixture.pool.query('INSERT INTO aione_auth_credentials(person_id,password_hash,must_change,activated_at) VALUES($1,$2,false,now())',[id,await hashPassword('Isolated permission test only 2026!')]);
 }
 await fixture.sync();
 const svc=createEmployeePermissionWriteback({pool:fixture.pool,enabled:()=>true});
 const app=express();app.use(express.json());server=app.listen(0,'127.0.0.1');await new Promise(r=>server.once('listening',r));
 const origin='http://127.0.0.1:'+server.address().port;
 const auth=createEmployeeAuthHttp(fixture.pool,{origins:[origin]});app.use('/api/v1/auth',auth.router);app.use(auth.authenticate);
 app.get('/api/permission/current',async(q,r)=>r.json(await svc.list(q.aioneIdentity)));
 app.post('/api/permission/requests',async(q,r)=>r.status(202).json(await svc.submit(q.aioneIdentity,q.body)));
 app.post('/api/permission/status',async(q,r)=>r.json(await svc.status(q.aioneIdentity,q.body.requestIds)));
 app.get('/permission',(_q,r)=>r.send('<main id="host"></main><script type="module">import {initSelectionPool} from "/js/pages/selection-pool.js";await initSelectionPool(document.querySelector("main"),{workspaceApi:async()=>({preferences:{},fields:[],identity:{admin:false}}),api:async(path,method="GET",body)=>{if(path==="/bootstrap")return {permissions:{configureGrants:true},identity:{memberId:"TEST-MANAGER"},channels:[],people:[]};if(path.startsWith("/records?"))return {items:[],records:[],total:0};const r=await fetch("/api/permission"+path.replace("/grants",""),{method,headers:{"content-type":"application/json","x-aione-request":"1"},...(body?{body:JSON.stringify(body)}:{})});const v=await r.json();if(!r.ok)throw Error(v.error||v.message);return v;}});</script>'));
 app.use(express.static(fileURLToPath(new URL('../../',import.meta.url))));
 app.use((e,_q,r,_n)=>r.status(e.statusCode||500).json({error:e.message}));
 const login=async account=>{const r=await fetch(origin+'/api/v1/auth/login',{method:'POST',headers:{origin,'x-aione-request':'1','content-type':'application/json'},body:JSON.stringify({account,password:'Isolated permission test only 2026!'})});assert.equal(r.status,200);return r.headers.get('set-cookie').split(';')[0];};
 const cookie=await login('TEST-MANAGER'),staffCookie=await login('TEST-STAFF');
 assert.equal((await fetch(origin+'/api/permission/current',{headers:{cookie:staffCookie}})).status,403);
 browser=await puppeteer.launch({executablePath:process.env.CHROME_BIN||(process.platform==='win32'?'C:/Program Files/Google/Chrome/Application/chrome.exe':'/usr/bin/google-chrome'),headless:true,args:['--no-sandbox']});
 const page=await browser.newPage();page.setDefaultTimeout(12000);const errors=[];page.on('pageerror',e=>errors.push(e.message));page.on('response',async r=>{if(r.status()>=400&&r.url().includes('/permission/'))console.log('Permission HTTP failure',r.status(),await r.text());});
 await page.setCookie({name:'__Host-aione-session',value:cookie.split('=')[1],url:origin,secure:true,httpOnly:true,path:'/'});
 await page.goto(origin+'/permission');await page.waitForSelector('[data-workspace-more] summary');await page.click('[data-workspace-more] summary');await page.click('[data-workspace-action=grants]');try{await page.waitForSelector('[data-person="TEST-STAFF"]');}catch(e){console.log('Dialog error',await page.$eval('[data-pool-message]',e=>e.textContent),errors);throw e;}
 assert.equal(await page.$eval('[data-person="TEST-RESERVED"] input',e=>e.disabled),true);
 assert.equal(await page.$('[data-permission="manageGrants"]'),null);
 await page.click('[data-person="TEST-STAFF"] [data-permission="assign"]');await page.click('[data-person="TEST-STAFF"] [data-permission="manage"]');await page.click('[data-save-grants]');
 await page.waitForFunction(()=>document.querySelector('[data-sync-status]').textContent.includes('正在等待'));
 const commands=(await svc.commands()).commands;assert.equal(commands.length,1);
 assert.equal((await fixture.pool.query("SELECT value->'TEST-STAFF'->>'manage' AS managed FROM selection_workspace_config WHERE key='pool-grants'")).rows[0].managed,'false');
 // ERP-native bridge is separately tested against the isolated MariaDB container.
 await svc.receipt({id:commands[0].id,status:'applied'});
 fixture.employees[1].businessPermissions={...commands[0].business,manageGrants:false};fixture.employees[1].version='erp-updated';await fixture.sync();
 await page.click('[data-refresh-grants]');await page.waitForFunction(()=>document.querySelector('[data-sync-status]').textContent==='业务权限已同步生效');
 await page.reload();await page.waitForSelector('[data-workspace-more] summary');await page.click('[data-workspace-more] summary');await page.click('[data-workspace-action=grants]');await page.waitForSelector('[data-person="TEST-STAFF"]');assert.equal(await page.$eval('[data-person="TEST-STAFF"] [data-permission="manage"]',e=>e.checked),true);
 assert.equal((await svc.status({personId:'TEST-MANAGER',identitySource:'canonical_database'},[commands[0].id])).requests[0].status,'synced');
 assert.deepEqual(errors,[]);
 console.log(JSON.stringify({passed:true,checks:['real account login','ordinary employee denied','original dialog reserved account disabled','sensitive permission not editable','committed queue persists without granting','receipt plus snapshot required','refresh retains new permission'],erpReceipt:'simulated here; native ERP tested separately',database:'isolated activation test schema'}));
}finally{if(browser)await browser.close();if(server)await new Promise(r=>server.close(r));await fixture.pool.end();}
