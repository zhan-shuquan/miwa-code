/* global mount, options, controller -- Browser fixture assigns these on window before page.evaluate. */
// Contract-only synthetic HTTP adapter; no ERP or production database.
import express from 'express';
import puppeteer from 'puppeteer-core';
import assert from 'node:assert/strict';
import {once} from 'node:events';
import {fileURLToPath} from 'node:url';
import {BINDINGS,fieldsFor,defaultLayout} from '../src/services/selection-workspace-contract.js';
import {ASSESSMENT_RULES} from '../../js/services/selection-assessment.js';
const fields=fieldsFor({fields:Object.keys(BINDINGS).map(id=>({id,label:id,options:''})),categories:[],brands:[],platforms:[],settings:{},entryDefaults:{}});
const layout=defaultLayout(fields),calls=[];
const boot={identity:{id:'fixture',name:'合成验收员工',admin:false},fields,layout,defaults:layout,connection:{online:false},parameters:{},preferences:{},itemAttributes:[],uploadPolicy:{maxBytes:1000000,maxMB:1},logisticsRelations:[],platformPolicies:{}};
let record={id:'fixture',selectionNo:'TEST-ONLY',version:1,status:'draft',data:{item_name:'合成测试',custom_商品长标题中文:'合成测试',skus:[],referenceLinks:[]},assets:[],events:[],jobs:[],assessments:{}};
boot.assessmentRules=ASSESSMENT_RULES;boot.researchChannels=[];
record.createdAt=new Date().toISOString();
const app=express();app.use(express.json());
app.use('/fixture',(req,res)=>{calls.push([req.method,req.path,req.body]);if(req.path==='/bootstrap')return res.json(boot);if(req.path==='/records/fixture'){if(req.method==='PATCH')record={...record,data:req.body.data,version:record.version+1};return res.json(record);}if(req.path==='/records')return res.json({items:[record],total:1});if(req.path==='/calculate')return res.json({});if(req.path==='/confirmation-check'||req.path==='/batch')return res.status(403).json({error:'No finalization'});if(req.path.includes('assets'))return res.json({assets:[]});return res.json({});});
app.use(express.static(fileURLToPath(new URL('../../',import.meta.url))));
const server=app.listen(0,'127.0.0.1');await once(server,'listening');const base='http://127.0.0.1:'+server.address().port;
const browser=await puppeteer.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe',headless:true,args:['--no-sandbox']});
try{
 const page=await browser.newPage(),errors=[],bad=[];page.on('pageerror',e=>errors.push(e.message));
 await page.setRequestInterception(true);page.on('request',r=>{if(!r.url().startsWith(base)&&!r.url().startsWith('data:')){bad.push(r.url());r.abort();}else if(r.url().includes('/api/v1/')){bad.push(r.url());r.abort();}else r.continue();});
 await page.goto(base+'/js/pages/selection-workspace.js');
 await page.evaluate(async()=>{document.body.innerHTML='<main></main>';location.hash='#/untouched';window.AIONE_SELECTION_PREVIEW=true;const {initSelectionWorkspace}=await import('/js/pages/selection-workspace.js');window.mount=initSelectionWorkspace;window.options={query:'id=fixture',preserveRoute:true,allowFinalization:false,api:async(path,method='GET',body)=>{const r=await fetch('/fixture'+path,{method,headers:{'content-type':'application/json'},...(body===undefined?{}:{body:JSON.stringify(body)})});if(!r.ok)throw Error('fixture refused');return r.json();},fetch:(path,opts)=>fetch(path.replace('/api/v1/selection-workspace','/fixture'),opts),onReady:c=>window.controller=c};await mount(document.querySelector('main'),'entry',options);});
 assert(await page.evaluate(()=>!!window.controller),await page.$eval('body',e=>e.innerText));
 await page.evaluate(async()=>{controller.getData().item_name='HTTP保存回读';await controller.save();});
 assert.equal(record.data.item_name,'HTTP保存回读');assert.equal(await page.evaluate(()=>location.hash),'#/untouched');
 assert(await page.$eval('[data-submit]',e=>e.disabled));assert(await page.$eval('[data-confirm-selection]',e=>e.disabled));
 await page.evaluate(async()=>{controller.dispose();window.controller=null;await mount(document.querySelector('main'),'entry',options);});
 assert.equal(await page.evaluate(()=>controller.getData().item_name),'HTTP保存回读');
 await page.evaluate(async()=>{controller.dispose();options.importSkuFile=async(file,id)=>{window.skuCallback={name:file.name,id};};await mount(document.querySelector('main'),'entry',options);const dt=new DataTransfer();dt.items.add(new File(['sku'],'sku.csv',{type:'text/csv'}));const input=document.querySelector('[data-spec-file]');input.files=dt.files;input.dispatchEvent(new Event('change'));});
 await page.waitForFunction(()=>!!window.skuCallback);assert.deepEqual(await page.evaluate(()=>window.skuCallback),{name:'sku.csv',id:'fixture'});assert(!calls.some(c=>c[1]==='/sku-file'));
 await page.evaluate(()=>document.querySelector('[data-submit]').dispatchEvent(new Event('click')));
 await new Promise(r=>setTimeout(r,100));assert(!calls.some(c=>c[1]==='/batch'));
 await page.evaluate(async()=>{controller.dispose();await mount(document.querySelector('main'),'list',{...options,preserveRoute:false,containerNavigation:true,listScope:'mine',isolatedList:true,allowedListActions:['edit','archive','restore']});});
 assert.equal(await page.$$eval('[data-action]',nodes=>nodes.map(n=>n.dataset.action).join(',')),'edit,archive,restore');
 assert.equal(await page.$('[data-new]'),null);assert.equal(await page.$('[data-import]'),null);
 assert(calls.some(c=>c[1]==='/records'));
 assert(await page.$('[data-open]'),await page.$eval('body',e=>e.innerText));
 await page.$eval('[data-open]',e=>e.click());assert((await page.evaluate(()=>location.hash)).includes('scope=mine'));
 assert.deepEqual(bad,[]);assert.deepEqual(errors,[]);console.log('PASS synthetic real HTTP adapter: injected save/read, onReady/dispose, query, preserveRoute, finalization denied, no default/production API calls');
}finally{await browser.close();server.closeAllConnections();await new Promise(r=>server.close(r));}
