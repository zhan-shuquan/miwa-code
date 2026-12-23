import assert from 'node:assert/strict';
const delay=ms=>new Promise(r=>setTimeout(r,ms));
export async function verifyResponsiveToolbar(page,out){
 const results=[];
 const geometry=()=>page.$eval('[data-toolbar-layout=measured]',bar=>{const r=bar.getBoundingClientRect(),visible=[...bar.children].filter(e=>!e.hidden&&window.getComputedStyle(e).display!=='none'),more=bar.querySelector('[data-workspace-more]').getBoundingClientRect(),search=bar.querySelector('.miwa-object-search').getBoundingClientRect();const css=window.getComputedStyle(bar),padding=(parseFloat(css.paddingLeft)||0)+(parseFloat(css.paddingRight)||0);return {width:r.width-padding,search:search.width,right:r.right-(parseFloat(css.paddingRight)||0),moreRight:more.right,scroll:bar.scrollWidth,client:bar.clientWidth,tops:visible.map(e=>Math.round(e.getBoundingClientRect().top)),direct:[...bar.querySelectorAll(':scope>[data-toolbar-key]')].map(e=>e.dataset.toolbarKey),overflow:[...bar.querySelectorAll('[data-workspace-more] [data-toolbar-placement=menu]')].map(e=>e.dataset.toolbarKey)};});
 await page.waitForSelector('[data-toolbar-layout=measured][data-visible-actions]');
 await page.evaluate(()=>{window.originalToolbarNodes=[...document.querySelectorAll('[data-toolbar-key]')];window.originalCard=document.querySelector('article[data-object-id]');});
 for(const width of [1920,1440,1280,1100]){
  await page.setViewport({width,height:1000});
  for(const collapsed of [false,true]){
   await page.evaluate(c=>{const t=document.querySelector('[data-context-toggle]');if(t&&(document.querySelector('[data-context-panel]').dataset.contextPanel==='collapsed')!==c)t.click();},collapsed);await delay(180);
   const g=await geometry();assert(g.scroll<=g.client+2,JSON.stringify(g));assert(Math.max(...g.tops)-Math.min(...g.tops)<=2,JSON.stringify(g));assert(Math.abs(g.right-g.moreRight)<=2,JSON.stringify(g));assert(Math.abs(g.search-Math.min(260,Math.max(120,g.width*.2)))<3,JSON.stringify(g));results.push({width,collapsed,...g});
  }
 }
 // Exercise the existing Sidebar width token and zoom without changing stored Shell settings.
 for(const sidebar of ['64px','224px','300px']){await page.evaluate(w=>document.querySelector('.app-body').style.setProperty('--desktop-sidebar',w),sidebar);await delay(150);const g=await geometry();assert(g.scroll<=g.client+2,JSON.stringify(g));results.push({sidebar,...g});}
 await page.evaluate(()=>document.querySelector('.app-body').style.removeProperty('--desktop-sidebar'));
 for(const zoom of ['1.25','1.5']){await page.evaluate(z=>document.documentElement.style.zoom=z,zoom);await delay(180);const g=await geometry();assert(g.scroll<=g.client+2,JSON.stringify(g));results.push({zoom,...g});}
 await page.evaluate(()=>document.documentElement.style.zoom='');await delay(150);
 assert(await page.evaluate(()=>window.originalToolbarNodes.every(n=>n.isConnected)&&window.originalCard===document.querySelector('article[data-object-id]')),'resize must not recreate cards or controls');
 await page.setViewport({width:1100,height:1000});await page.evaluate(()=>{if(document.querySelector('[data-context-panel]').dataset.contextPanel==='collapsed')document.querySelector('[data-context-toggle]').click();});await delay(180);await page.screenshot({path:out+'/toolbar-narrow.png'});
 await page.locator('[data-workspace-more]>summary').click();await page.screenshot({path:out+'/toolbar-overflow.png'});assert(await page.$eval('[data-workspace-more]',e=>e.contains(document.querySelector('[data-workspace-action=trash]'))));await page.mouse.click(10,10);assert.equal(await page.$eval('[data-workspace-more]',e=>e.open),false);
 await page.setViewport({width:1920,height:1000});await delay(180);const wide=await geometry();assert(wide.direct.includes('export')&&wide.direct.includes('sort'));await page.screenshot({path:out+'/toolbar-wide.png'});
 // Configuration contract on the real shared component, independent from business permissions.
 const probe=await page.browser().newPage();await probe.setViewport({width:1700,height:900});await probe.goto(new URL('/',page.url()).href);
 await probe.evaluate(async()=>{const {createUniversalWorkspace}=await import('/js/components/universal-workspace.js');document.body.innerHTML='<main id="toolbar-contract" style="width:1200px"></main>';window.calls=0;window.allowed=false;window.ws=createUniversalWorkspace(document.querySelector('main'),{pageId:'toolbar-contract',views:['card','list'],toolbarMode:'adaptive',responsiveToolbar:true,toolbarActions:{export:{order:5,priority:200},import:{permitted:()=>window.allowed},test:{enabled:false}},moreActions:[{key:'test',label:'管理检查',onClick:()=>window.calls++}],onExportRequest:()=>window.calls++,sortOptions:[{value:'a',label:'默认排序'}]});window.exportNode=window.ws.nodes.exportButton;window.ws.nodes.exportButton.querySelector('.miwa-toolbar-label').textContent='导出完整商品资料';});
 await delay(180);
 assert.equal(await probe.$eval('[data-workspace-import]',e=>window.getComputedStyle(e).display),'none');
 await probe.locator('[data-workspace-export]').click();assert.equal(await probe.evaluate(()=>window.calls),1);
 await probe.locator('[data-workspace-more]>summary').click();assert.equal(await probe.$eval('[data-workspace-action=test]',e=>e.getAttribute('aria-disabled')),'true');await probe.$eval('[data-workspace-action=test]',e=>e.click());assert.equal(await probe.evaluate(()=>window.calls),1);
 await probe.evaluate(()=>{window.allowed=true;window.ws.adaptive.setAction('test',{enabled:true});window.ws.adaptive.refresh();});await delay(150);await probe.$eval('[data-workspace-action=test]',e=>e.click());assert.equal(await probe.evaluate(()=>window.calls),2);
 await probe.evaluate(()=>{window.ws.adaptive.setAction('export',{priority:0});document.querySelector('main').style.width='320px';});await delay(180);
 assert(await probe.$eval('[data-workspace-export]',e=>e===window.exportNode&&!!e.closest('[data-workspace-more]')));
 await probe.locator('[data-workspace-more]>summary').click();await probe.locator('[data-workspace-export]').click();assert.equal(await probe.evaluate(()=>window.calls),3);
 await probe.evaluate(()=>document.querySelector('main').style.width='1200px');await delay(180);assert(await probe.$eval('[data-workspace-export]',e=>e===window.exportNode&&!e.closest('[data-workspace-more]')));
 await probe.evaluate(()=>{window.ws.nodes.exportButton.disabled=true;window.ws.adaptive.setAction('export',{enabled:false});});await delay(100);await probe.evaluate(()=>window.ws.adaptive.setAction('export',{enabled:true}));await delay(100);assert.equal(await probe.$eval('[data-workspace-export]',e=>e.disabled),true,'toolbar enabling must not override domain disabled state');
 const order=await probe.$$eval('[data-toolbar-layout]>[data-toolbar-key]',es=>es.map(e=>e.dataset.toolbarKey));assert.equal(order[0],'export');
 await probe.evaluate(()=>{window.mutationCount=0;window.monitor=new MutationObserver(rs=>window.mutationCount+=rs.length);window.monitor.observe(document.querySelector('[data-toolbar-layout]'),{subtree:true,attributes:true,childList:true});});await delay(500);assert.equal(await probe.evaluate(()=>window.mutationCount),0,'settled layout must not loop');
 for(const width of [1000,500,900,350,1200])await probe.evaluate(w=>document.querySelector('main').style.width=w+'px',width);await delay(180);assert(await probe.$eval('[data-toolbar-layout]',e=>e.scrollWidth<=e.clientWidth+2));
 await probe.close();await page.setViewport({width:1440,height:1000});await delay(150);return results;
}
