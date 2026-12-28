import assert from 'node:assert/strict';
import puppeteer from 'puppeteer-core';
import {workHomeFixture} from './work-home-p0-fixture.mjs';
const f=await workHomeFixture();let browser;
try{
 browser=await puppeteer.launch({executablePath:process.env.CHROME_PATH||'/usr/bin/google-chrome',headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});
 const page=await browser.newPage();await page.setViewport({width:1440,height:1000});
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 // The normal entry has no acceptance query and the fixture injects no live flag.
 await page.goto(f.base+'/#/work',{waitUntil:'domcontentloaded'});
 const frame=await (await page.waitForSelector('#aione-work-v11-frame',{timeout:45000})).contentFrame();
 await frame.waitForFunction(()=>document.querySelector('footer')?.textContent.includes('已同步'));
 assert.equal(await page.evaluate(()=>window.AIONE_WORK_HOME_LIVE_ENABLED),undefined);
 assert.equal(await page.$eval('#aione-work-v11-frame',e=>e.title),'AIONE 我的工作');
 process.env.AIONE_WORK_HOME_V11_ENABLED='false';
 await page.evaluateOnNewDocument(()=>{window.AIONE_WORK_HOME_LIVE_ENABLED=true;});
 await page.goto(f.base+'/?workHomeV11=1#/work-mine',{waitUntil:'domcontentloaded'});
 await page.waitForFunction(()=>document.querySelector('#app-main-host')?.textContent.includes('开展工作')||document.querySelector('#app-main-host')?.textContent.includes('工作事项'),{timeout:45000});
 assert.equal(await page.$('#aione-work-v11-frame'),null,'Query/global cannot override server pause');
 // A paused isolated candidate must still show the accepted page, without enabling writes.
 process.env.AIONE_WORK_CANDIDATE='true';
 for (const route of ['work','work-mine']) {
  await page.goto(f.base+'/?entryRegression='+route+'#/'+route,{waitUntil:'domcontentloaded'});
  const candidateFrame=await page.waitForFrame(f=>f.url().includes('/pages/work-home/v11-preview.html'),{timeout:45000});
  await candidateFrame.waitForFunction(()=>document.querySelector('footer')?.textContent.includes('已同步'));
  assert.match(await candidateFrame.$eval('body',e=>e.textContent),/开展工作/);
 }
 const frozen=await fetch(f.base+'/api/v1/work-home',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({content:'must remain blocked',requestId:crypto.randomUUID()})});
 assert.equal(frozen.status,503,'Rendering V1.1 must not activate candidate writes');
 await page.goto(f.base+'/#/work?view=favorites',{waitUntil:'domcontentloaded'});
 await page.waitForFunction(()=>document.querySelector('#app-main-host')?.textContent.includes('工作事项'),{timeout:45000});
 assert.equal(await page.$('#aione-work-v11-frame'),null,'Existing scoped work views remain available');
 assert.deepEqual(errors,[]);
 console.log('PASS personal home root and mine use V1.1; paused candidate retains original UI and blocks writes; noncandidate rollback and scoped views retained');
}finally{await browser?.close();await f.close();}
