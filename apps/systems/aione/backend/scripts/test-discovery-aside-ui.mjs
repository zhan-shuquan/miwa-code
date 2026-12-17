// Desktop presentation acceptance only: original App Shell + in-memory fixtures.
// No production credentials, database, external API or business writes.
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFile,mkdir,writeFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import path from 'node:path';
import {once} from 'node:events';
import puppeteer from 'puppeteer-core';
import {channels} from '../../preview/workspace-v11/channels.js';
const root=path.resolve(fileURLToPath(new URL('../../',import.meta.url)));
const output=path.resolve(process.env.AIONE_UI_EVIDENCE||'preflight-output/discovery-aside');
await mkdir(output,{recursive:true});
const first='ui-86000', second='ui-86001';
const names={[first]:'界面验收甲',[second]:'界面验收乙'};
const rows=[null,first,second].map((owner,i)=>({id:'ui-'+i,discoveryNo:'FX26121700'+(i+1),title:'界面验收商品'+i,discoverer:first,discovererName:names[first],createdAt:'2026-12-17T01:00:00Z',owner,ownerName:names[owner],claimedAt:owner?'2026-12-17T02:00:00Z':null,sources:[{channelId:i===2?'1688':'instagram',url:i===2?'https://detail.1688.com/offer/1234567890123.html':'https://www.instagram.com/p/ui-fixture-'+i}],events:[]}));
const streams=new Set(),requests=[];
function invalidate(){for(const res of streams)res.write('event: invalidate\ndata: {}\n\n');}
const server=createServer(async(req,res)=>{
  const url=new URL(req.url,'http://local'),p=url.pathname;
  const personId=(req.headers.cookie||'').includes('ui-person='+second)?second:first;
  const json=(body,status=200)=>{res.writeHead(status,{'content-type':'application/json'});res.end(JSON.stringify(body));};
  if(p.startsWith('/api/')){
    requests.push({method:req.method,path:p});
    if(p.endsWith('/events')){res.writeHead(200,{'content-type':'text/event-stream','cache-control':'no-store'});res.write('event: ready\ndata: {}\n\n');streams.add(res);req.on('close',()=>streams.delete(res));return;}
    if(p==='/api/v1/auth/session')return json({purpose:'business',identity:{personId,subjectId:personId,displayName:names[personId],subjectType:'person'}});
    if(p.endsWith('/workspace/me'))return json({personId,name:names[personId],role:'internal'});
    if(p.endsWith('/workspace/mode'))return json({production:true});
    if(p.endsWith('/workspace/sources')&&req.method==='GET')return json({records:rows});
    if(p.endsWith('/workspace/sources')&&req.method==='POST'){let text='';for await(const c of req)text+=c;const body=JSON.parse(text);rows.push({...rows[0],id:'ui-added',discoveryNo:'FX261217004',owner:null,ownerName:null,claimedAt:null,sources:[{channelId:'1688',url:body.text}]});invalidate();return json({ok:true,results:[{id:'ui-added'}]});}
    if(p.endsWith('/command')){let text='';for await(const c of req)text+=c;const body=JSON.parse(text),r=rows.find(r=>p.includes('/'+r.id+'/'));if(body.action==='claim'){r.owner=personId;r.ownerName=names[personId];r.claimedAt=new Date().toISOString();}else if(body.action==='unclaim'){r.owner=null;r.ownerName=null;r.claimedAt=null;}else return json({error:'fixture action not allowed'},400);invalidate();return json({ok:true});}
    return json({ok:true,records:[],items:[],tasks:[],notices:[],manageInvitations:false});
  }
  try{
    const target=path.resolve(root,'.'+decodeURIComponent(p==='/'?'/index.html':p));
    if(!target.startsWith(root+path.sep))return json({},403);
    const data=await readFile(target);const ext=path.extname(target);
    res.writeHead(200,{'content-type':({'.html':'text/html','.js':'text/javascript','.css':'text/css','.svg':'image/svg+xml','.png':'image/png','.json':'application/json'})[ext]||'application/octet-stream'});res.end(p==='/js/config/release-runtime.js'?data.toString()+'\nwindow.AIONE_API_BASE_URL=location.origin;':data);
  }catch{res.writeHead(404);res.end();}
});
server.listen(Number(process.env.AIONE_UI_PORT||0),'127.0.0.1');await once(server,'listening');
const base='http://127.0.0.1:'+server.address().port;
console.log('UI_PREVIEW '+base+'/index.html#/product-home?view=discovery');
if(process.argv.includes('--serve')){process.on('SIGINT',()=>{for(const s of streams)s.end();server.close();});}
else{
let browser,page;const errors=[],blocked=[],checks=[];
try{
  browser=await puppeteer.launch({executablePath:process.env.CHROME_PATH||'C:/Program Files/Google/Chrome/Application/chrome.exe',headless:true});
  page=await browser.newPage();await page.setViewport({width:1440,height:1000});
  page.on('pageerror',e=>errors.push(e.message));
  await page.evaluateOnNewDocument(()=>{window.AIONE_API_BASE_URL=location.origin;});
  await page.setRequestInterception(true);
  page.on('request',r=>{if(!r.url().startsWith(base)){blocked.push(r.url());void r.abort();}else void r.continue();});
  const url=base+'/index.html#/product-home?view=discovery';
  await page.goto(url,{waitUntil:'domcontentloaded'});
  await page.waitForSelector('[data-context-panel="expanded"]',{timeout:15000});
  await page.waitForSelector('[data-realtime="connected"]');
  assert.equal(await page.$$eval('#aside-host .pw-channel',x=>x.length),channels.length);
  assert.equal(await page.$$eval('main [data-discovery-channels]',x=>x.length),0);
  const actual=await page.$$eval('#aside-host .pw-channel',xs=>xs.map(x=>({url:x.getAttribute('href'),logo:x.querySelector('img')?.getAttribute('src')})));
  for(let i=0;i<channels.length;i++){if(channels[i].url)assert.equal(actual[i].url,channels[i].url);if(actual[i].logo)assert.equal(actual[i].logo,channels[i].logo);}
  const box=await page.$eval('#aside-host',e=>({width:e.getBoundingClientRect().width,overflow:window.getComputedStyle(e.querySelector('.context-aside-body')).overflowY}));
  assert.equal(box.width,300);assert.equal(box.overflow,'auto');checks.push('original channel catalogue, URLs and logos in single 300px independently scrolling Shell Aside');
  const card=id=>'article[data-object-id="'+id+'"]';
  assert(await page.$(card('ui-0')+' [data-object-action=claim]'));
  assert(await page.$(card('ui-1')+' [data-object-action=unclaim]'));
  assert.equal(await page.$eval(card('ui-2')+' [aria-disabled=true]',e=>e.textContent),'已被认领');
  assert.equal(await page.$(card('ui-2')+' [data-object-action]'),null);
  await page.screenshot({path:path.join(output,'desktop-cards-expanded.png'),fullPage:true});
  const wide=await page.$eval('.app-main',e=>e.getBoundingClientRect().width);
  await page.click('[data-context-toggle]');assert.equal(await page.$eval('.app-main',e=>e.getBoundingClientRect().width),wide+260);
  await page.reload({waitUntil:'domcontentloaded'});await page.waitForSelector('[data-context-panel=collapsed]');
  await page.screenshot({path:path.join(output,'desktop-collapsed.png')});
  checks.push('collapse expands Main by 260px and persists after reload');
  await page.setCookie({name:'ui-person',value:second,url:base});await page.reload({waitUntil:'domcontentloaded'});await page.waitForSelector('[data-context-panel=expanded]');
  await page.setCookie({name:'ui-person',value:first,url:base});await page.reload({waitUntil:'domcontentloaded'});await page.waitForSelector('[data-context-panel=collapsed]');await page.click('[data-context-toggle]');checks.push('preferences isolated per person');
  await page.waitForSelector(card('ui-0')+' [data-object-action=claim]');
  await page.click(card('ui-0')+' [data-object-action=claim]');await page.waitForSelector(card('ui-0')+' [data-object-action=unclaim]');
  await page.click(card('ui-0')+' [data-object-action=unclaim]');await page.waitForSelector(card('ui-0')+' [data-object-action=claim]');
  await page.$eval(card('ui-1')+' [data-purchase-url]',e=>{e.value='https://detail.1688.com/offer/9999999999999.html';});
  rows[0].owner=second;rows[0].ownerName=names[second];rows[0].claimedAt=new Date().toISOString();invalidate();
  await page.waitForSelector(card('ui-0')+' [aria-disabled=true]');
  assert.equal(await page.$eval(card('ui-1')+' [data-purchase-url]',e=>e.value),'https://detail.1688.com/offer/9999999999999.html');
  rows[0].owner=null;rows[0].ownerName=null;rows[0].claimedAt=null;invalidate();await page.waitForSelector(card('ui-0')+' [data-object-action=claim]');
  checks.push('existing SSE consumer updates three presentation states and retains unsaved link; synthetic claim/unclaim callbacks unchanged');
  await page.click('[data-workspace-view=list]');await page.waitForSelector('tr[data-object-id="ui-2"] [aria-disabled=true]');
  await page.evaluate(()=>window.scrollTo(0,0));
  await page.screenshot({path:path.join(output,'desktop-list.png')});
  assert(await page.$('tr[data-object-id="ui-0"] [data-object-action=claim]'));assert(await page.$('tr[data-object-id="ui-1"] [data-object-action=unclaim]'));checks.push('same public action renderer in card and list');
  await page.click('[data-add]');await page.waitForSelector('dialog[open] textarea');await page.type('dialog[open] textarea','https://detail.1688.com/offer/7777777777777.html');await page.click('dialog[open] button[type=submit],dialog[open] form .pw-primary');await page.waitForSelector('tr[data-object-id="ui-added"]');checks.push('manual add preserved (memory fixture only)');
  await page.setViewport({width:1280,height:900});assert.equal(await page.$eval('#aside-host',e=>e.getBoundingClientRect().width),300);assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>window.innerWidth),false);checks.push('1280px Desktop no horizontal page overflow');
  await page.setViewport({width:1000,height:900});await page.waitForSelector('main [data-discovery-channels]');assert.equal(await page.$eval('#aside-host',e=>window.getComputedStyle(e).display),'none');checks.push('existing sub-1100 layout retains original Main channel nodes');
  await page.setViewport({width:1440,height:1000});await page.waitForSelector('#aside-host [data-discovery-channels]');
  await page.goto(base+'/index.html#/product-home?view=images');await page.waitForFunction(()=>!document.querySelector('.app-body').hasAttribute('data-context-panel'));assert.equal(await page.$$eval('#aside-host [data-discovery-channels]',x=>x.length),0);checks.push('route exit releases Aside; no second sidebar on other pages');
  assert.deepEqual(errors,[]);assert(requests.filter(x=>x.method==='POST').every(x=>x.path.startsWith('/api/v1/discovery/workspace/sources')));
  await writeFile(path.join(output,'result.json'),JSON.stringify({checks,errors,externalRequestsBlocked:blocked.length,scope:'local synthetic Desktop UI; no public concurrency or production writes'},null,2));
  console.log(JSON.stringify({checks,errors,output},null,2));
}catch(e){console.error(JSON.stringify({errors,body:await page?.$eval("body",e=>e.innerText.slice(0,2300)),requests:requests.slice(0,15)}));throw e;}finally{await browser?.close();for(const s of streams)s.end();server.close();}
}
