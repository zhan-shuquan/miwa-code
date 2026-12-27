import assert from 'node:assert/strict';
import puppeteer from 'puppeteer-core';
import {workHomeFixture} from './work-home-p0-fixture.mjs';
const f=await workHomeFixture();let browser;
try{
 browser=await puppeteer.launch({executablePath:process.env.CHROME_PATH||'/usr/bin/google-chrome',headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});
 const page=await browser.newPage();await page.setViewport({width:1440,height:1000});
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 // The normal entry has no acceptance query and the fixture injects no live flag.
 await page.goto(f.base+'/#/work-mine',{waitUntil:'domcontentloaded'});
 const frame=await (await page.waitForSelector('#aione-work-v11-frame',{timeout:45000})).contentFrame();
 await frame.waitForFunction(()=>document.querySelector('footer')?.textContent.includes('已同步'));
 assert.equal(await page.evaluate(()=>window.AIONE_WORK_HOME_LIVE_ENABLED),undefined);
 assert.equal(await page.$eval('#aione-work-v11-frame',e=>e.title),'AIONE 我的工作');
 process.env.AIONE_WORK_HOME_V11_ENABLED='false';
 await page.evaluateOnNewDocument(()=>{window.AIONE_WORK_HOME_LIVE_ENABLED=true;});
 await page.goto(f.base+'/?workHomeV11=1#/work-mine',{waitUntil:'domcontentloaded'});
 await page.waitForFunction(()=>document.querySelector('#app-main-host')?.textContent.includes('开展工作')||document.querySelector('#app-main-host')?.textContent.includes('工作事项'),{timeout:45000});
 assert.equal(await page.$('#aione-work-v11-frame'),null,'Query/global cannot override server pause');
 assert.deepEqual(errors,[]);
 console.log('PASS desktop formal entry without query/global; pause falls back to existing page; query spoof cannot enable V1.1');
}finally{await browser?.close();await f.close();}
