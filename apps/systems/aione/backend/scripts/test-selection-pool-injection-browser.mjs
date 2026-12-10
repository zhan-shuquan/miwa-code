/* global mount, opts, exportPath -- Browser fixture assigns these on window before page.evaluate. */
// Synthetic HTTP contract test only: no production or ERP connections.
import express from 'express';import puppeteer from 'puppeteer-core';import assert from 'node:assert/strict';import {once} from 'node:events';import {fileURLToPath} from 'node:url';
const app=express(),calls=[];app.use(express.json());
const boot={identity:{memberId:'TEST-POOL'},channels:[],people:[],importFields:[],permissions:{collect:true,manage:false,assign:false,configureGrants:false},uploadPolicy:{maxBytes:1000000}};
app.get('/fixture/bootstrap',(_req,res)=>res.json(boot));app.get('/fixture/records',(req,res)=>{calls.push(req.url);res.json({items:[],total:0});});
app.use(express.static(fileURLToPath(new URL('../../',import.meta.url))));const server=app.listen(0,'127.0.0.1');await once(server,'listening');const base='http://127.0.0.1:'+server.address().port;
const browser=await puppeteer.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe',headless:true,args:['--no-sandbox']});
try{
 const page=await browser.newPage(),bad=[],errors=[];page.on('pageerror',e=>errors.push(e.message));await page.setRequestInterception(true);page.on('request',r=>{if((!r.url().startsWith(base)&&!r.url().startsWith('data:'))||r.url().includes('/api/v1/')){bad.push(r.url());r.abort();}else r.continue();});
 await page.goto(base+'/js/pages/selection-pool.js');
 await page.evaluate(async()=>{document.body.innerHTML='<main></main>';location.hash='#/product-home?view=entry&scope=pool';window.mount=(await import('/js/pages/selection-pool.js')).initSelectionPool;window.opts={initialScope:'pending',api:async p=>(await fetch('/fixture'+p)).json(),download:async p=>{window.exportPath=p;},importMaterials:async(id,onApplied)=>{window.importCalled=true;await onApplied();}};await mount(document.querySelector('main'),opts);});
 assert(calls.every(url=>new URL(url,base).searchParams.get('scope')==='pending'));
 await page.click('[data-export]');await page.waitForFunction(()=>!!window.exportPath);assert((await page.evaluate(()=>exportPath)).includes('/pool/export?'));
 await page.click('[data-import]');await page.waitForFunction(()=>window.importCalled===true);assert(calls.length>=2);
 await page.evaluate(async()=>{delete opts.download;await mount(document.querySelector('main'),opts);});await page.click('[data-export]');await page.waitForFunction(()=>document.querySelector('[data-pool-message]').textContent.includes('已阻止回退默认接口'));
 assert.deepEqual(bad,[]);assert.deepEqual(errors,[]);console.log('PASS pool injected HTTP list scope, export callback, original import callback, fail-closed missing transport; zero default/production requests');
}finally{await browser.close();server.closeAllConnections();await new Promise(r=>server.close(r));}
