// Narrow PR263 acceptance: real Vercel bridge -> isolated Cloud Run -> isolated
// PostgreSQL. Synthetic sessions only; no discovery command or business writes.
import assert from 'node:assert/strict';
import {readFile,writeFile,mkdir} from 'node:fs/promises';
import puppeteer from 'puppeteer-core';
const base='https://miwa-aione-test-git-fix-discover-7c6463-info-64613987s-projects.vercel.app';
const path='/api/v1/discovery/workspace/events',isolation='test_realtime_pr262';
const sessions=JSON.parse(await readFile(process.env.AIONE_REALTIME_SESSION_FILE,'utf8'));
assert(sessions.every(s=>['86000','86001','86009'].includes(s.personId)&&/^[A-Za-z0-9_-]{43}$/.test(s.token)&&Date.parse(s.expiresAt)>Date.now()));
const cookie='__Host-aione-session='+sessions[0].token;
const results=[],attempts=[];
for(const [name,origin,site,authenticated,status] of [
 ['same-origin',base,'same-origin',true,200],
 ['wrong-origin','https://invalid.example','same-origin',true,403],
 ['cross-site',base,'cross-site',true,403],
 ['null-origin','null','same-origin',true,403],
 ['no-session',base,'same-origin',false,401]
]){
 const r=await fetch(base+path,{headers:{origin,'sec-fetch-site':site,...(authenticated?{cookie}:{})},signal:AbortSignal.timeout(15000)});
 assert.equal(r.status,status,name);assert.equal(r.headers.get('x-aione-isolation'),isolation,name);
 if(status===200){assert.match(r.headers.get('content-type'),/^text\/event-stream/);const reader=r.body.getReader(),decoder=new TextDecoder();let text='';while(!text.includes('event: ready')){const {value,done}=await reader.read();if(done)break;text+=decoder.decode(value,{stream:true});}assert.match(text,/event: ready/);await reader.cancel();}
 else assert((await r.json()).error);
 results.push({name,status,revision:r.headers.get('x-aione-revision')});
}
const d=await fetch(base+'/api/v1/discovery/workspace/diagnostics',{headers:{cookie}});assert.equal(d.status,200);const diagnostics=await d.json();assert.equal(diagnostics.database,'aione_selection_candidate');assert.equal(diagnostics.role,'aione_selection_candidate');assert.equal(diagnostics.schema,isolation);
const browser=await puppeteer.launch({executablePath:process.env.CHROME_PATH||'C:/Program Files/Google/Chrome/Application/chrome.exe',headless:true,args:['--no-sandbox']});
try{
 const page=await browser.newPage();await page.setCookie({name:'__Host-aione-session',value:sessions[0].token,url:base,path:'/',secure:true,httpOnly:true,sameSite:'Lax'});
 await page.setRequestInterception(true);let first=true;
 page.on('request',r=>{
   const u=new URL(r.url());if(u.hostname==='aione.miwa-happyhouse.com'||u.hostname.includes('aione-backend-current')){attempts.push(u.origin);void r.abort();return;}
   if(r.url()===base+path&&first){first=false;void r.respond({status:404,contentType:'application/json',body:'{"error":"old_revision_not_found"}'});return;}
   void r.continue();
 });
 await page.goto(base+'/index.html#/product-home?view=discovery',{waitUntil:'domcontentloaded'});
 await page.waitForSelector('[data-realtime=connected]',{timeout:45000});assert.equal(first,false);assert.deepEqual(attempts,[]);
 results.push({name:'native-browser-404-then-real-cloud-recovery',state:'connected',manualRefresh:false});
 await mkdir('preflight-output',{recursive:true});await writeFile('preflight-output/realtime-origin-public.json',JSON.stringify({passed:true,base,diagnostics,results,productionRequests:attempts},null,2));
 console.log(JSON.stringify({passed:true,diagnostics,results}));
}finally{await browser.close();}
