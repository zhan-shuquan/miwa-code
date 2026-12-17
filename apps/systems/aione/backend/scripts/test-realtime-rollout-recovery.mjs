import assert from 'node:assert/strict';
import http from 'node:http';
import {once} from 'node:events';
import {readFile} from 'node:fs/promises';
import puppeteer from 'puppeteer-core';

// Native browser EventSource, not a fake reconnect implementation. No business
// database, credentials or production requests are involved in this regression.
const source=await readFile(new URL('../../js/services/realtime-business-sync.js',import.meta.url),'utf8');
let attempts=0,mode='rollout';
const server=http.createServer((req,res)=>{
  if(req.url==='/client.js'){res.setHeader('Content-Type','text/javascript');return res.end(source);}
  if(req.url==='/events'){
    attempts++;
    if(mode==='rollout'&&attempts===1){res.writeHead(404,{'Content-Type':'application/json'});return res.end('{"error":"not_found"}');}
    if(mode==='denied'){res.writeHead(403,{'Content-Type':'application/json'});return res.end('{"error":"denied"}');}
    res.writeHead(200,{'Content-Type':'text/event-stream','Cache-Control':'no-store'});
    res.write('event: ready\ndata: {}\n\n');
    req.on('close',()=>res.end());return;
  }
  res.setHeader('Content-Type','text/html');res.end('<main>Isolated SSE rollout regression</main>');
});
server.listen(0,'127.0.0.1');await once(server,'listening');
const browser=await puppeteer.launch({executablePath:process.env.CHROME_PATH||'C:/Program Files/Google/Chrome/Application/chrome.exe',headless:true,args:['--no-sandbox']});
try{
  const page=await browser.newPage();await page.goto('http://127.0.0.1:'+server.address().port);
  await page.evaluate(async()=>{const {subscribeBusinessSync}=await import('/client.js');window.states=[];window.sub=subscribeBusinessSync({url:'/events',reconcile:async()=>{},onStatus:s=>window.states.push(s)});});
  await page.waitForFunction(()=>window.states.includes('connected'),{timeout:6500});
  assert.equal(attempts,2);await page.evaluate(()=>window.sub.close());
  console.log('PASS native EventSource recovers from rollout 404 without page refresh');
  attempts=0;mode='denied';
  await page.evaluate(async()=>{const {subscribeBusinessSync}=await import('/client.js');window.states=[];window.sub=subscribeBusinessSync({url:'/events',reconcile:async()=>{throw Object.assign(Error('expired'),{status:401});},onStatus:s=>window.states.push(s)});});
  await page.waitForFunction(()=>window.states.includes('unauthorized'));
  await new Promise(r=>setTimeout(r,1600));assert.equal(attempts,1);
  console.log('PASS expired session stops closed-stream recovery; no authentication bypass');
  attempts=0;
  await page.evaluate(async()=>{const {subscribeBusinessSync}=await import('/client.js');window.states=[];window.sub=subscribeBusinessSync({url:'/events',reconcile:async()=>{},onStatus:s=>window.states.push(s)});});
  await page.waitForFunction(()=>window.states.includes('reconnecting'));
  await page.evaluate(()=>window.sub.close());await new Promise(r=>setTimeout(r,1600));assert.equal(attempts,1);
  console.log('PASS unmount cancels scheduled stream recovery');
}finally{await browser.close();server.closeAllConnections();await new Promise(r=>server.close(r));}
