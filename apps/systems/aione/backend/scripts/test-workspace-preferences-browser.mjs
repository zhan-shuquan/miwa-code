import assert from 'node:assert/strict';
import {once} from 'node:events';
import {fileURLToPath} from 'node:url';
import express from 'express';
import puppeteer from 'puppeteer-core';

const app=express();
app.use(express.static(fileURLToPath(new URL('../../',import.meta.url))));
const server=app.listen(0,'127.0.0.1');
await once(server,'listening');
let browser;
try {
  browser=await puppeteer.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe',headless:true,args:['--no-sandbox']});
  const page=await browser.newPage();
  const url='http://127.0.0.1:'+server.address().port+'/';
  const mount=async()=>page.evaluate(async()=>{
    document.body.replaceChildren();
    const {createUniversalWorkspace}=await import('/js/components/universal-workspace.js');
    window.testWorkspace=createUniversalWorkspace(document.body,{pageId:'acceptance-preferences',views:['card','list']});
    return window.testWorkspace.getState().cardColumns;
  });
  await page.setViewport({width:1200,height:800});
  await page.goto(url);
  assert.equal(await mount(),4);
  await page.select('[data-card-column-switch]','6');
  await page.setViewport({width:390,height:844});
  await page.reload();
  assert.equal(await mount(),2);
  await page.select('[data-card-column-switch]','3');
  await page.reload();
  assert.equal(await mount(),3,'mobile preference survives reload');
  await page.setViewport({width:1200,height:800});
  await page.reload();
  assert.equal(await mount(),6,'mobile preference must not overwrite desktop');
  console.log(JSON.stringify({passed:true,checks:['desktop default','mobile default','mobile reload','desktop preference isolation']}));
} finally {
  await browser?.close();
  await new Promise(resolve=>server.close(resolve));
}
