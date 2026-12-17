// Requires short-lived SYNTHETIC cookies, never real employee credentials.
import assert from 'node:assert/strict';import {readFile,writeFile,mkdir} from 'node:fs/promises';import puppeteer from 'puppeteer-core';
const base='https://miwa-aione-test-git-fix-discover-80e115-info-64613987s-projects.vercel.app',ws='/api/v1/discovery/workspace';
if(!process.env.AIONE_REALTIME_SESSION_FILE)throw Error('Private synthetic session file required');
const sessions=JSON.parse(await readFile(process.env.AIONE_REALTIME_SESSION_FILE,'utf8'));
assert.deepEqual(sessions.map(s=>s.personId),['86000','86001','86009']);assert(sessions.every(s=>/^[A-Za-z0-9_-]{43}$/.test(s.token)&&Date.parse(s.expiresAt)>Date.now()));
const browser=await puppeteer.launch({executablePath:process.env.CHROME_PATH||'C:/Program Files/Google/Chrome/Application/chrome.exe',headless:true,args:['--no-sandbox']});
const pages=[],timings=[],checks=[],errors=[],productionAttempts=[],markers=new Set(),run=Date.now().toString(36),started=Date.now();let report={passed:false,base,run};
await mkdir('preflight-output',{recursive:true});
try{
 for(const s of sessions){const c=await browser.createBrowserContext();const p=await c.newPage();pages.push(p);await p.setViewport({width:1440,height:1000});
   await p.setCookie({name:'__Host-aione-session',value:s.token,url:base,path:'/',secure:true,httpOnly:true,sameSite:'Lax'});
   await p.setRequestInterception(true);p.on('request',r=>{if(r.url().includes('aione-backend-current')||new URL(r.url()).hostname==='aione.miwa-happyhouse.com'){productionAttempts.push(new URL(r.url()).origin);void r.abort();}else void r.continue();});
   p.on('pageerror',e=>errors.push(e.message));p.on('response',r=>{if(r.url().startsWith(base+'/api/v1/discovery/workspace/'))markers.add(r.headers()['x-aione-isolation']||'missing');});
   await p.goto(base+'/index.html#/product-home?view=discovery',{waitUntil:'domcontentloaded'});
   await p.waitForSelector('[data-discovery-state=all]',{timeout:45000});
   await p.evaluate(()=>[...document.querySelectorAll('button')].find(b=>b.textContent.startsWith('查看全部待认领')).click());
   await p.select('[data-workspace-filter-key=progress]','');
   await p.waitForSelector('[data-realtime=connected]',{timeout:15000});
 }
 const request=(i,path,body,key=crypto.randomUUID())=>pages[i].evaluate(async({path,body,key})=>{const r=await fetch(path,{method:body?'POST':'GET',headers:{'content-type':'application/json','x-aione-request':'1','idempotency-key':key},body:body?JSON.stringify(body):undefined});return {status:r.status,body:await r.json(),isolation:r.headers.get('x-aione-isolation'),revision:r.headers.get('x-aione-revision')};},{path,body,key});
 const diag=await request(0,ws+'/diagnostics');assert.equal(diag.status,200);assert.equal(diag.body.database,'aione_selection_candidate');assert.equal(diag.body.schema,'test_realtime_pr262');assert.equal(diag.body.role,'aione_selection_candidate');report.diagnostics=diag.body;
 for(let i=0;i<3;i++){const me=await request(i,ws+'/me');assert.equal(me.body.personId,sessions[i].personId);}
 const added=await request(0,ws+'/sources',{text:'https://item.rakuten.co.jp/isolated/realtime-'+run});assert.equal(added.status,200);const id=added.body.results[0].id,sel='[data-object-id="'+id+'"]';report.recordId=id;
 // The claim notification reconciles each already-open full App Shell.
 await request(0,ws+'/sources/'+id+'/command',{action:'claim'});await request(0,ws+'/sources/'+id+'/command',{action:'unclaim'});
 const observe=(p,owner)=>p.waitForFunction((sel,owner)=>{const c=[...document.querySelectorAll(sel)].find(e=>e.getClientRects().length);return c&&(owner?c.textContent.includes('隔离验收'+owner)&&!c.querySelector('[data-object-action=claim]'):!!c.querySelector('[data-object-action=claim]'));},{timeout:10000},sel,owner);
 await Promise.all(pages.map(p=>observe(p,null)));
 for(let n=0;n<5;n++)for(const action of ['claim','unclaim']){const start=performance.now();await pages[0].click(sel+' [data-object-action='+action+']');await Promise.all(pages.map(p=>observe(p,action==='claim'?'86000':null)));timings.push({iteration:n+1,action,milliseconds:Math.round(performance.now()-start)});}
 checks.push('five claim/unclaim cycles update all three independent public sessions');
 await pages[1].click('[data-workspace-view=list]');
 await pages[2].click('[data-batch-enter]');
 await pages[2].click('[data-batch-item="'+id+'"]');assert.equal(await pages[2].$eval('[data-batch-confirm]',e=>e.disabled),false);
 const countBefore=await pages[2].$eval('[data-discovery-unclaimed]',e=>Number(e.textContent.split('·').at(-1).trim()));
 const before=(await request(0,ws+'/sources/'+id)).body;
 const results=await Promise.all(pages.map((_,i)=>request(i,ws+'/sources/'+id+'/command',{action:'claim'})));assert.equal(results.filter(r=>r.status===200).length,1);
 const record=(await request(0,ws+'/sources/'+id)).body,winner=sessions.findIndex(s=>s.personId===record.owner);assert(record.claimedAt);await Promise.all(pages.map(p=>observe(p,record.owner)));
 assert.equal(record.events.filter(e=>e.event_type==='discovery.claim').length,before.events.filter(e=>e.event_type==='discovery.claim').length+1);assert.equal(record.workSessions.length,before.workSessions.length+1);
 for(const p of pages)assert.equal(await p.$eval('[data-discovery-unclaimed]',e=>Number(e.textContent.split('·').at(-1).trim())),countBefore-1);
 if(winner!==2){assert.equal(await pages[2].$eval('[data-batch-count]',e=>e.textContent),'已选 0 条');assert.equal(await pages[2].$eval('[data-batch-confirm]',e=>e.disabled),true);}
 checks.push('unclaimed count and batch claim eligibility automatically updated');
 checks.push('one concurrent claimant, card/list owner and time, one work session and event');
 const observer=(winner+1)%3;await pages[observer].setOfflineMode(true);await request(winner,ws+'/sources/'+id+'/command',{action:'unclaim'});await pages[observer].setOfflineMode(false);await observe(pages[observer],null);checks.push('offline observer reconnects and recovers authoritative state without refresh');
 const draft=await request(0,ws+'/sources',{text:'https://item.rakuten.co.jp/isolated/draft-'+run});const draftId=draft.body.results[0].id,ds='[data-object-id="'+draftId+'"] [data-purchase-url]';await request(0,ws+'/sources/'+draftId+'/command',{action:'claim'});await pages[0].waitForSelector(ds,{visible:true});await pages[0].type(ds,'https://detail.1688.com/offer/12345678901234567890.html');
 await request(1,ws+'/sources/'+id+'/command',{action:'claim'});await observe(pages[0],'86001');assert.equal(await pages[0].$eval(ds,e=>e.value),'https://detail.1688.com/offer/12345678901234567890.html');assert(await pages[0].$eval(ds,e=>e===document.activeElement));await request(1,ws+'/sources/'+id+'/command',{action:'unclaim'});checks.push('other employee actions preserve unsaved SKU-source link and input focus');
 const cdp=await pages[1].createCDPSession();await cdp.send('Network.enable');let rotations=0;cdp.on('Network.eventSourceMessageReceived',e=>{if(e.eventName==='ready')rotations++;});
 const deadline=Date.now()+100000;while(rotations<2&&Date.now()<deadline)await new Promise(r=>setTimeout(r,250));assert(rotations>=2,'two 45-second rotations required');await cdp.detach();
 const key=crypto.randomUUID();await request(0,ws+'/sources/'+id+'/command',{action:'claim'},key);await observe(pages[1],'86000');const once=(await request(0,ws+'/sources/'+id)).body;await request(0,ws+'/sources/'+id+'/command',{action:'claim'},key);const twice=(await request(0,ws+'/sources/'+id)).body;assert.equal(once.events.length,twice.events.length);assert.equal(once.workSessions.length,twice.workSessions.length);checks.push('two SSE rotations and idempotent retry preserve updates without duplicate work');
 const endDiag=await request(0,ws+'/diagnostics');report.poolAfter=endDiag.body.pool;assert.equal(endDiag.body.pool.waiting,0);assert.equal(endDiag.body.pool.max,3);
 for(let i=0;i<3;i++)await pages[i].screenshot({path:'preflight-output/public-realtime-'+sessions[i].personId+'.png',fullPage:true});
 await request(2,'/api/v1/auth/logout',{});await request(0,ws+'/sources/'+id+'/command',{action:'unclaim'});await pages[2].waitForSelector('[data-realtime=unauthorized]',{timeout:15000});assert.equal(await pages[2].$('[data-object-id]'),null);checks.push('revoked synthetic session disconnects and removes stale business content');
 assert.equal(productionAttempts.length,0,'browser attempted production access');assert(!markers.has('missing'));assert.deepEqual([...markers],['test_realtime_pr262']);assert.equal(errors.length,0,errors.join(String.fromCharCode(10)));
 report={...report,passed:timings.every(t=>t.milliseconds<1000),timings,checks,durationSeconds:Math.round((Date.now()-started)/1000),isolationMarkers:[...markers],productionTouched:false};
 assert(report.passed,'public end-to-end latency exceeds 1 second; keep PR unmerged');
}catch(e){report={...report,error:e.message,timings,checks,errors};for(let i=0;i<pages.length;i++){await pages[i].screenshot({path:'preflight-output/public-failure-'+i+'.png',fullPage:true});report['page'+i]=await pages[i].$eval('body',e=>e.innerText.slice(0,4000));}throw e;}
finally{await writeFile('preflight-output/realtime-public.json',JSON.stringify(report,null,2));console.log(JSON.stringify(report));await browser.close();}
