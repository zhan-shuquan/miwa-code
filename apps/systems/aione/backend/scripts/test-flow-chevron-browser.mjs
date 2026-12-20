import assert from 'node:assert/strict';
import puppeteer from 'puppeteer-core';
const browser=await puppeteer.launch({executablePath:'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',headless:true,args:['--no-sandbox']});
try{
 const page=await browser.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('http://127.0.0.1:8782/__preview/as/86000');await page.waitForSelector('[data-selection-scope=all]');await page.waitForSelector('article[data-object-id]');
 await page.click('[data-selection-scope=all]');
 for(const width of [1440,1100,900]){
 await page.setViewport({width,height:1000});
 const result=await page.evaluate(()=>{const host=document.querySelector('.miwa-business-progress--chevron'),rows=[...host.querySelectorAll('.miwa-business-flow')].map(e=>{const r=e.getBoundingClientRect();return {left:r.left,right:r.right,height:r.height,visible:r.height>0,overflow:e.scrollWidth>e.clientWidth+1};}),heading=document.querySelector('[data-selection-heading]').getBoundingClientRect();return {rows,left:heading.left,right:heading.right,details:host.querySelectorAll('details').length};});
 assert.equal(result.rows.length,2);assert.equal(result.details,0);assert(result.rows.every(r=>r.visible&&!r.overflow&&Math.abs(r.left-result.left)<1&&Math.abs(r.right-result.right)<1),JSON.stringify(result));assert(result.rows[0].height>result.rows[1].height);
 }
 await page.click('[data-flow-key=decision]');await page.waitForSelector('[data-object-id="assignment-test-9"]');assert.equal(await page.$$eval('article[data-object-id]',es=>es.length),1);assert(await page.$('[data-flow-key=decision][aria-pressed=true]'));await page.reload();await page.waitForSelector('.miwa-flow-children button');assert.equal(await page.$$eval('.miwa-flow-children b',es=>es.length),3);
 await page.setViewport({width:1440,height:1000});await page.screenshot({path:'C:/Users/美和商会/.codex/.chatgpt-projects/g-p-6a731bfc1ea4819198eed4e96a9eb01b/pr269-chevron-20261220.png'});
 const legacy=await page.evaluate(async()=>{const {renderBusinessProgress,renderFlow}=await import('/js/components/flow-component.js');const h=document.createElement('div');renderBusinessProgress(h,[{key:'a',label:'A',children:[{label:'B'}]}],{activeKey:'a',expanded:false});const unchanged=!!h.querySelector('details:not([open])')&&!h.classList.contains('miwa-business-progress--chevron');renderFlow(h,[{label:'A',actor:'员工'}],{route:true});return unchanged&&h.classList.contains('miwa-business-flow--route')&&!h.classList.contains('miwa-business-flow--chevron');});assert(legacy);assert.deepEqual(errors,[]);console.log('PASS chevron: two visible aligned rows at 1440/1100/900; heights; phase filtering; counts; reload; legacy collapsed/route variants unchanged; no JS errors.');
}finally{await browser.close();}

