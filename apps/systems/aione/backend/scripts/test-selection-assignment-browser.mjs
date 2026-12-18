import assert from 'node:assert/strict';
import puppeteer from 'puppeteer-core';
const base=process.env.SELECTION_PREVIEW_URL||'http://127.0.0.1:8780';
const browser=await puppeteer.launch({executablePath:process.env.BROWSER_PATH||'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',headless:true,args:['--no-sandbox']});
const errors=[];
try{
 const contexts=await Promise.all([browser.createBrowserContext(),browser.createBrowserContext()]);
 const [manager,employee]=await Promise.all(contexts.map(c=>c.newPage()));
 for(const page of [manager,employee]){await page.setViewport({width:1440,height:1000});page.on('pageerror',e=>errors.push(e.message));page.on('dialog',d=>d.accept());}
 await manager.goto(base+'/__preview/as/86000');await manager.waitForSelector('[data-selection-scope=pending]');
 assert.equal(await manager.$$eval('[data-selection-scope]',els=>els.length),3);
 await manager.click('[data-selection-scope=pending]');
 await manager.waitForSelector('[data-object-id="assignment-test-1"] [data-object-action=assign]');
 await manager.click('[data-object-id="assignment-test-1"] [data-object-action=assign]');
 await manager.waitForSelector('dialog input[type=search]');assert((await manager.$eval('dialog',e=>e.getBoundingClientRect().width))<=330);if(process.env.PREVIEW_SCREENSHOT)await manager.screenshot({path:process.env.PREVIEW_SCREENSHOT.replace('.png','-member.png')});await manager.type('dialog input[type=search]','86001');
 await manager.click('dialog [data-members] button');await manager.waitForFunction(()=>!document.querySelector('dialog'));
 await employee.goto(base+'/__preview/as/86001');await employee.waitForSelector('[data-object-id="assignment-test-1"]');
 assert.match(await employee.$eval('[data-object-id="assignment-test-1"]',el=>el.textContent),/分配选品/);
 await manager.click('[data-selection-scope=pending]');await manager.click('[data-batch-enter]');
 await manager.click('[data-batch-item="assignment-test-2"]');await manager.click('[data-batch-item="assignment-test-3"]');await manager.click('[data-batch-confirm]');
 await manager.waitForSelector('dialog input[type=search]');await manager.type('dialog input[type=search]','86001');await manager.click('dialog [data-members] button');await manager.waitForFunction(()=>!document.querySelector('dialog'));
 await employee.goto(base+'/#/work');await employee.waitForSelector('[data-work-open="selection-research:assignment-test-1"]');
 assert(await employee.$('[data-work-open="selection-research:assignment-test-2"]'));
 await employee.click('[data-work-open="selection-research:assignment-test-1"]');await employee.waitForFunction(()=>location.hash.includes('id=assignment-test-1'));
 await employee.waitForFunction(()=>document.body.innerText.includes('市场调研'));
 await manager.goto(base+'/#/product-home?view=entry&scope=all');await manager.waitForSelector('[data-object-id="assignment-test-1"]');
 await manager.click('[data-workspace-view=list]');
 assert(await manager.$('[data-workspace-table-body=list] [data-object-id="assignment-test-1"]'));
 for(const width of [1440,1100,900]){await manager.setViewport({width,height:1000});await new Promise(r=>setTimeout(r,150));const result=await manager.$eval('.miwa-universal-workspace__toolbar',el=>({height:el.getBoundingClientRect().height,scroll:el.scrollWidth,width:el.clientWidth}));assert(result.height<90,JSON.stringify({width,result}));}
 await manager.setViewport({width:1440,height:1000});await manager.click('[data-card-column-switch]');await manager.select('[data-card-column-switch]','4');
 if(process.env.PREVIEW_SCREENSHOT)await manager.screenshot({path:process.env.PREVIEW_SCREENSHOT,fullPage:true});
 await manager.click('[data-object-id="assignment-test-1"] [data-object-action=interact]');
 await manager.waitForSelector('dialog textarea[name=body]');await manager.waitForFunction(()=>document.querySelector('dialog select[name=recipients]')?.options.length>0);
 await manager.type('dialog textarea[name=body]','隔离浏览器验收评论');await manager.select('dialog select[name=recipients]','86001');await manager.click('dialog button[type=submit]');
 await manager.waitForFunction(()=>document.querySelector('.miwa-object-conversation')?.textContent.includes('隔离浏览器验收评论'));
 await manager.evaluate(()=>[...document.querySelectorAll('.miwa-object-interactions button')].find(b=>b.textContent.startsWith('收藏')).click());
 await manager.waitForFunction(()=>document.querySelector('.miwa-object-interactions')?.textContent.includes('已收藏'));
 if(process.env.PREVIEW_SCREENSHOT)await manager.screenshot({path:process.env.PREVIEW_SCREENSHOT.replace('.png','-interaction.png')});
 await manager.click('dialog [data-close]');await manager.reload();await manager.waitForSelector('[data-object-id="assignment-test-1"] [data-object-action=interact]');await manager.click('[data-object-id="assignment-test-1"] [data-object-action=interact]');
 await manager.waitForFunction(()=>document.querySelector('.miwa-object-conversation')?.textContent.includes('隔离浏览器验收评论'));
 assert.match(await manager.$eval('.miwa-object-interactions',e=>e.textContent),/已收藏/);
 await employee.goto(base+'/#/product-home?view=entry&scope=mine');await employee.waitForSelector('[data-object-id="assignment-test-1"] [data-object-action=interact]');await employee.click('[data-object-id="assignment-test-1"] [data-object-action=interact]');
 await employee.waitForSelector('.miwa-object-conversation article button');await employee.click('.miwa-object-conversation article button');await employee.type('dialog textarea[name=body]','86001合成回复');await employee.click('dialog button[type=submit]');
 await employee.waitForFunction(()=>document.querySelector('.miwa-object-conversation')?.textContent.includes('86001合成回复'));
 const notices=await employee.evaluate(()=>fetch('/api/v1/selection-workspace/pool/interaction-notices').then(r=>r.json()));assert(notices.items.some(n=>n.summary==='隔离浏览器验收评论'));
 assert.deepEqual(errors,[]);
 console.log('PASS desktop actual App Shell: 3 scopes; single and batch assign; independent 86001 work-home and original workspace deep link; card/list; 1440/1100/900 toolbar; no JS errors.');
}finally{await browser.close();}
