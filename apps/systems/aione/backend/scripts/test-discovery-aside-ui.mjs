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
import {personalDriveSubmissionFolder} from '../src/services/selection-drive-folder-bindings.js';
assert.equal(personalDriveSubmissionFolder('86009','internal'),null);
assert.equal(personalDriveSubmissionFolder('86001','external'),null);
const root=path.resolve(fileURLToPath(new URL('../../',import.meta.url)));
const output=path.resolve(process.env.AIONE_UI_EVIDENCE||'preflight-output/discovery-aside');
await mkdir(output,{recursive:true});
const first='86000', second='86001'; // Synthetic sessions only; no real credentials.
const names={[first]:'界面验收甲',[second]:'界面验收乙'};
const rows=[null,first,second].map((owner,i)=>({id:'ui-'+i,discoveryNo:'FX26121700'+(i+1),title:'界面验收商品'+i,discoverer:first,discovererName:names[first],createdAt:'2026-12-17T01:00:00Z',owner,ownerName:names[owner],claimedAt:owner?'2026-12-17T02:00:00Z':null,sources:[{channelId:i===2?'1688':'instagram',url:i===2?'https://detail.1688.com/offer/1234567890123.html':'https://www.instagram.com/p/ui-fixture-'+i}],events:[]}));
const streams=new Set(),requests=[];
if(process.argv.includes('--serve'))rows.push({...rows[2],id:'ui-completed',discoveryNo:'FX261217005',libraryCompletion:{at:'2026-12-17T03:00:00Z'},selectionId:'synthetic-selection',selectionNo:'ui261217001'});
function invalidate(){for(const res of streams)res.write('event: invalidate\ndata: {}\n\n');}
const server=createServer(async(req,res)=>{
  const url=new URL(req.url,'http://local'),p=url.pathname;
  const personId=(req.headers.cookie||'').includes('ui-person='+second)?second:first;
  const json=(body,status=200)=>{res.writeHead(status,{'content-type':'application/json'});res.end(JSON.stringify(body));};
  if(p==='/preview-fixture/product.svg'){res.writeHead(200,{'content-type':'image/svg+xml'});res.end('<svg xmlns="http://www.w3.org/2000/svg" width="240" height="160"><rect width="240" height="160" rx="12" fill="#e8f2ed"/><rect x="80" y="30" width="80" height="70" rx="8" fill="#176b4d"/><text x="52" y="135" font-size="16">PREVIEW ONLY</text></svg>');return;}
  if(p==='/preview-as'&&[first,second].includes(url.searchParams.get('member'))){res.writeHead(302,{'set-cookie':'ui-person='+url.searchParams.get('member')+'; Path=/; SameSite=Lax','location':'/index.html#/product-home?view=discovery'});res.end();return;}
  if(p.startsWith('/api/')){
    requests.push({method:req.method,path:p});
    if(p.endsWith('/events')){res.writeHead(200,{'content-type':'text/event-stream','cache-control':'no-store'});res.write('event: ready\ndata: {}\n\n');streams.add(res);req.on('close',()=>streams.delete(res));return;}
    if(p==='/api/v1/auth/session')return json({purpose:'business',identity:{personId,subjectId:personId,displayName:names[personId],subjectType:'person'}});
    if(p==='/api/v1/selection-runtime')return json({mode:'candidate',apiBase:'/api/v1/selection-candidate',isolated:true});
    if(p==='/api/v1/selection-candidate/pool/records/synthetic-selection')return json({id:'synthetic-selection',selectionNo:'ui261217001',sourceFacts:{image:'/preview-fixture/product.svg'}});
    if(p==='/api/v1/selection-candidate/pool/records/denied-selection')return json({error:'记录不存在或无权访问'},404);
    if(p==='/api/v1/selection-candidate/pool/preflight')return json({valid:1,duplicate:0,invalid:0,suspected:0,rows:[{title:'合成导入商品'}]});
    if(p==='/api/v1/selection-candidate/pool/collect')return json({items:[{state:'created',id:'synthetic-only'}]});
    if(p.endsWith('/workspace/me'))return json({personId,name:names[personId],role:'internal',submissionFolder:personalDriveSubmissionFolder(personId,'internal')});
    if(p.endsWith('/workspace/mode'))return json({production:true});
    if(p.endsWith('/workspace/sources')&&req.method==='GET')return json({records:rows.filter(r=>!r.deleted)});
    if(p.endsWith('/workspace/sources')&&req.method==='POST'){let text='';for await(const c of req)text+=c;const body=JSON.parse(text);rows.push({...rows[0],id:'ui-added',discoveryNo:'FX261217004',owner:null,ownerName:null,claimedAt:null,sources:[{channelId:'1688',url:body.text}]});invalidate();return json({ok:true,results:[{id:'ui-added',saved:true,duplicate:false}]});}
    if(p.endsWith('/command')){let text='';for await(const c of req)text+=c;const body=JSON.parse(text),r=rows.find(r=>p.includes('/'+r.id+'/'));if(body.action==='claim'){r.owner=personId;r.ownerName=names[personId];r.claimedAt=new Date().toISOString();}else if(body.action==='unclaim'){r.owner=null;r.ownerName=null;r.claimedAt=null;}else if(body.action==='candidate'&&r.owner===personId){if(!/^https:\/\/detail\.1688\.com\/offer\/\d+\.html$/.test(body.url))return json({error:'请粘贴完整1688商品链接'},400);r.purchaseSource={url:body.url};}else if(body.action==='delete'&&r.owner===personId&&!r.libraryCompletion){r.deleted=true;}else if(body.action==='restore'&&r.deleted){r.deleted=false;r.owner=null;r.ownerName=null;r.claimedAt=null;}else return json({error:'此合成记录不允许该操作'},400);invalidate();return json({ok:true});}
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
  await page.waitForSelector(card('ui-1'));
  assert.equal(await page.$eval('[data-discovery-state=mine]',e=>e.getAttribute('aria-pressed')),'true');
  assert.equal(await page.$(card('ui-0')),null);
  assert.equal(await page.$$eval('[data-workspace-filter-key=discoverer],[data-discovery-unclaimed]',xs=>xs.length),0);
  assert.equal(await page.$$eval('.miwa-flow-node',xs=>xs.length),6);
  assert.deepEqual(await page.$$eval('.miwa-flow-node',xs=>xs.map(x=>x.dataset.tooltip.split('：')[0])),['员工操作','员工操作','员工操作','员工操作','员工操作','系统自动']);
  assert.equal(await page.$$eval('[data-workspace-filter-key=progress]',xs=>xs.length),0);
  assert.equal(await page.$$eval('[data-workspace-more] button',xs=>xs.filter(x=>x.textContent==='导入').length),0);
  assert.equal(await page.$eval('.miwa-discovery-submission',e=>e.hidden),true);
  assert.equal(await page.$eval('.miwa-discovery-submission a',e=>e.href),personalDriveSubmissionFolder(first,'internal').url);
  await page.click('[data-discovery-state=all]');
  await page.click('[data-batch-enter]');await page.waitForSelector('[data-batch-controls]:not([hidden])');
  assert.equal(await page.$$eval('[data-batch-item]',xs=>xs.length),2);
  assert.equal(await page.$eval('[data-batch-confirm]',e=>e.disabled),true);
  assert.equal(await page.$eval('[data-batch-controls]',e=>window.getComputedStyle(e).position),'static');
  await page.click('[data-batch-all]');assert.equal(await page.$$eval('[data-batch-item]:checked',xs=>xs.length),2);
  assert.equal(await page.$eval('[data-batch-confirm]',e=>e.disabled),false);
  await page.click('[data-batch-cancel]');
  assert.deepEqual(await page.$$eval('[data-discovery-state]',xs=>xs.map(x=>x.textContent)),['我的认领 · 1','待认领 · 1','已完成 · 0','全部 · 3']);
  await page.locator(card('ui-1')+' summary').click();
  await page.locator(card('ui-1')+' summary').click();
  await page.waitForSelector(card('ui-1')+' [data-object-action=delete]:not([disabled])');
  assert.equal(await page.$eval(card('ui-1')+' [data-object-action=delete]',e=>e.disabled),false);
  assert.equal(requests.filter(x=>x.method==='POST').length,0);checks.push('closing action menu without choosing delete preserves record and claim without writes');
  assert(await page.$(card('ui-0')+' [data-object-action=claim]'));
  assert(await page.$(card('ui-1')+' [data-object-action=unclaim]'));
  assert.equal(await page.$eval(card('ui-2')+' [aria-disabled=true]',e=>e.textContent),'已被认领');
  assert.equal(await page.$(card('ui-2')+' [data-object-action=claim],'+card('ui-2')+' [data-object-action=delete],'+card('ui-2')+' [data-object-action=archive]'),null);
  await page.screenshot({path:path.join(output,'desktop-cards-expanded.png'),fullPage:true});
  const wide=await page.$eval('.app-main',e=>e.getBoundingClientRect().width);
  await page.click('[data-context-toggle]');assert.equal(await page.$eval('.app-main',e=>e.getBoundingClientRect().width),wide+260);
  await page.reload({waitUntil:'domcontentloaded'});await page.waitForSelector('[data-context-panel=collapsed]');
  await page.screenshot({path:path.join(output,'desktop-collapsed.png')});
  checks.push('collapse expands Main by 260px and persists after reload');
  await page.setCookie({name:'ui-person',value:second,url:base});await page.reload({waitUntil:'domcontentloaded'});await page.waitForSelector('[data-context-panel=expanded]');
  await page.waitForSelector(card('ui-2'));
  assert.equal(await page.$(card('ui-1')),null);
  assert.equal(await page.$eval('.miwa-discovery-submission a',e=>e.href),'https://drive.google.com/drive/folders/1sOFL3s1uc0o4V0FKuknuy7WAFnN4Hx5d');
  checks.push('86000/86001 own claim scopes, six steps, server-bound personal folders and removal of duplicate person filters');
  await page.setCookie({name:'ui-person',value:first,url:base});await page.reload({waitUntil:'domcontentloaded'});await page.waitForSelector('[data-context-panel=collapsed]');await page.click('[data-context-toggle]');checks.push('preferences isolated per person');
  await page.click('[data-discovery-state=all]');
  await page.waitForSelector(card('ui-0')+' [data-object-action=claim]');
  await page.click(card('ui-0')+' [data-object-action=claim]');await page.waitForSelector(card('ui-0')+' [data-object-action=unclaim]');
  await page.waitForFunction(()=>document.querySelector('[data-discovery-content] [role=status]')?.textContent.includes('已处理'));
  await page.locator(card('ui-0')+' summary').click();await page.locator(card('ui-0')+' [data-object-action=unclaim]').click();await page.waitForSelector(card('ui-0')+' [data-object-action=claim]');
  await page.waitForFunction(()=>document.querySelector('[data-discovery-content] [role=status]')?.textContent.includes('已处理'));
  // Resolve the live input and write in one browser task: $eval's element handle
  // can become detached between protocol calls during the command's SSE redraw.
  await page.click(card('ui-1')+' [data-object-action=candidate]');
  await page.evaluate(selector=>{const e=document.querySelector(selector);e.focus();e.value='https://detail.1688.com/offer/9999999999999.html';e.dispatchEvent(new Event('input',{bubbles:true}));},'dialog[open] [data-purchase-url]');
  rows[0].owner=second;rows[0].ownerName=names[second];rows[0].claimedAt=new Date().toISOString();invalidate();
  await page.waitForSelector(card('ui-0')+' [aria-disabled=true]');
  assert.equal(await page.$eval('dialog[open] [data-purchase-url]',e=>e.value),'https://detail.1688.com/offer/9999999999999.html');
  rows[0].owner=null;rows[0].ownerName=null;rows[0].claimedAt=null;invalidate();await page.waitForSelector(card('ui-0')+' [data-object-action=claim]');
  checks.push('existing SSE consumer updates three presentation states and retains unsaved link; synthetic claim/unclaim callbacks unchanged');
  await page.click('dialog[open] [data-close]');
  await page.click('[data-workspace-view=list]');await page.waitForSelector('tr[data-object-id="ui-2"] [aria-disabled=true]');
  await page.evaluate(()=>window.scrollTo(0,0));
  await page.screenshot({path:path.join(output,'desktop-list.png')});
  assert(await page.$('tr[data-object-id="ui-0"] [data-object-action=claim]'));assert(await page.$('tr[data-object-id="ui-1"] [data-object-action=unclaim]'));checks.push('same public action renderer in card and list');
  await page.click('[data-add]');await page.waitForSelector('dialog[open] textarea');await page.type('dialog[open] textarea','https://detail.1688.com/offer/7777777777777.html');await page.click('dialog[open] button[type=submit],dialog[open] form .pw-primary');await page.waitForSelector('tr[data-object-id="ui-added"]');checks.push('manual add preserved (memory fixture only)');
  await page.setViewport({width:1280,height:900});assert.equal(await page.$eval('#aside-host',e=>e.getBoundingClientRect().width),300);assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>window.innerWidth),false);checks.push('1280px Desktop no horizontal page overflow');
  for(const width of [1920,1440,1280,1100]){
    await page.setViewport({width,height:1000});
    for(const collapsed of [false,true]){
      await page.evaluate(value=>{const toggle=document.querySelector('[data-context-toggle]');if((document.querySelector('[data-context-panel]').dataset.contextPanel==='collapsed')!==value)toggle.click();},collapsed);
      await new Promise(resolve=>setTimeout(resolve,80));
      const layout=await page.$eval('.miwa-universal-workspace__toolbar',bar=>({width:bar.clientWidth,scroll:bar.scrollWidth,tops:[...bar.children].filter(n=>n.getBoundingClientRect().height>0&&!n.hidden).map(n=>Math.round(n.getBoundingClientRect().top+n.getBoundingClientRect().height/2))}));
      assert(layout.scroll<=layout.width+1,JSON.stringify({width,collapsed,layout}));
      assert(Math.max(...layout.tops)-Math.min(...layout.tops)<4,JSON.stringify({width,collapsed,layout}));
      const route=await page.$eval('.miwa-business-flow--navigation',e=>({display:window.getComputedStyle(e).display,width:e.clientWidth,scroll:e.scrollWidth,border:window.getComputedStyle(e.querySelector('li'),'::after').borderTopWidth,clip:window.getComputedStyle(e.querySelector('li')).clipPath}));assert.equal(route.display,'block');assert.equal(route.border,'0px');assert.equal(route.clip,'none');assert(route.scroll<=route.width+1);
      await page.click('[data-batch-enter]');
      const batch=await page.$eval('[data-batch-controls]',e=>({width:e.clientWidth,scroll:e.scrollWidth,top:e.getBoundingClientRect().top,bar:e.closest('.miwa-universal-workspace__toolbar').getBoundingClientRect().top}));assert(batch.scroll<=batch.width+1,JSON.stringify({width,collapsed,batch}));assert(Math.abs(batch.top-batch.bar)<8);
      if(width===1440&&!collapsed)await page.screenshot({path:path.join(output,'batch-inline.png')});
      await page.click('[data-batch-cancel]');
    }
  }
  checks.push('1920/1440/1280/1100px with Aside open and closed: single toolbar row, no overflow');
  await page.setViewport({width:1440,height:1000});
  await page.click('[data-workspace-import]');await page.waitForSelector('dialog[open] input[type=file]');
  await page.screenshot({path:path.join(output,'import-dialog.png')});
  await page.$eval('dialog[open] input[type=file]',el=>{const transfer=new DataTransfer();transfer.items.add(new File(['商品ID,标题\n12345678901234567890,合成商品'],'test.csv',{type:'text/csv'}));el.files=transfer.files;el.dispatchEvent(new Event('change'));});
  await page.click('dialog[open] [data-preview]');await page.waitForSelector('dialog[open] [data-collect]:not([disabled])');await page.click('dialog[open] [data-collect]');
  await page.waitForFunction(()=>document.querySelector('dialog[open] [role=status]')?.textContent.includes('加入 1 条'));await page.$eval('dialog[open]',d=>d.close());
  checks.push('manual workbook UI uses runtime-bound existing preflight/collect endpoints (synthetic transport), no production fallback');
  rows[1].libraryCompletion={at:'2026-12-17T03:00:00Z'};rows[1].selectionId='synthetic-selection';rows[1].selectionNo='ui261217001';invalidate();
  await page.waitForFunction(()=>document.querySelector('[data-discovery-state=completed]')?.textContent==='已完成 · 1');
  await page.click('[data-discovery-state=completed]');assert.equal(await page.$$eval('tr[data-object-id]',xs=>xs.length),1);
  await page.waitForSelector('tr[data-object-id="ui-1"] .miwa-related-object-image img');
  assert.equal(await page.$eval('tr[data-object-id="ui-1"] .miwa-related-object-image',a=>a.getAttribute('href')),'/#/product-home?view=entry&id=synthetic-selection');
  await page.select('[data-card-column-switch]','3');await page.waitForSelector('article[data-object-id="ui-1"] .miwa-related-object-image img');
  rows[2].libraryCompletion={at:'2026-12-17T03:01:00Z'};rows[2].selectionId='denied-selection';rows[2].selectionNo='ui261217002';invalidate();
  await page.waitForFunction(()=>document.querySelector('[data-discovery-state=completed]')?.textContent==='已完成 · 2');
  await page.waitForSelector('article[data-object-id="ui-2"]');
  assert.equal(await page.$('article[data-object-id="ui-2"] .miwa-related-object-image'),null);
  assert.equal(await page.$('article[data-object-id="ui-2"] a[href*="view=entry"]'),null);
  await page.screenshot({path:path.join(output,'related-completed.png'),fullPage:true});
  await page.reload({waitUntil:'domcontentloaded'});await page.waitForSelector('[data-discovery-state=mine][aria-pressed=true]');
  checks.push('completed scope includes other claimants; exact authorized related selection shows main image in card/list; denied related object stays unlinked; default stays mine even empty');
  await page.setViewport({width:1000,height:900});await page.waitForSelector('main [data-discovery-channels]');assert.equal(await page.$eval('#aside-host',e=>window.getComputedStyle(e).display),'none');checks.push('existing sub-1100 layout retains original Main channel nodes');
  await page.setViewport({width:1440,height:1000});await page.waitForSelector('#aside-host [data-discovery-channels]');
  await page.goto(base+'/index.html#/product-home?view=images');await page.waitForFunction(()=>!document.querySelector('.app-body').hasAttribute('data-context-panel'));assert.equal(await page.$$eval('#aside-host [data-discovery-channels]',x=>x.length),0);checks.push('route exit releases Aside; no second sidebar on other pages');
  assert.deepEqual(errors,[]);assert(requests.filter(x=>x.method==='POST').every(x=>x.path.startsWith('/api/v1/discovery/workspace/sources')||x.path.startsWith('/api/v1/selection-candidate/pool/')));
  await writeFile(path.join(output,'result.json'),JSON.stringify({checks,errors,externalRequestsBlocked:blocked.length,scope:'local synthetic Desktop UI; no public concurrency or production writes'},null,2));
  console.log(JSON.stringify({checks,errors,output},null,2));
}catch(e){console.error(JSON.stringify({errors,body:await page?.$eval("body",e=>e.innerText.slice(0,2300)),requests:requests.slice(0,15)}));throw e;}finally{await browser?.close();for(const s of streams)s.end();server.close();}
}
