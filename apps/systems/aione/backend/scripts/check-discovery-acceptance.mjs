import puppeteer from 'puppeteer-core';
import assert from 'node:assert/strict';
import {readFile,writeFile,readdir,mkdir} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
const state=JSON.parse(await readFile(new URL('../preview-evidence/local-acceptance/server.json',import.meta.url),'utf8'));
const browser=await puppeteer.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe',headless:true,args:['--no-sandbox']});
try{
  const page=await browser.newPage();await page.setViewport({width:1440,height:1000});
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  // No request interception, cookie injection, or identity override: use the real login form.
  await page.goto(state.url,{waitUntil:'networkidle0'});
  await page.locator('input[name=account]').fill(state.account);
  await page.locator('input[name=password]').fill(state.password);
  await page.locator('#aione-preview-auth-host button[type=submit]').click();
  await page.waitForSelector('[data-workspace-import]',{visible:true,timeout:15000});
  const identity=await page.evaluate(async()=>{const r=await fetch('/api/v1/discovery/workspace/me');return {status:r.status,body:await r.json()};});
  assert.equal(identity.status,200);assert.equal(identity.body.personId,state.account);
  const cookie=(await page.cookies()).find(c=>c.name==='__Host-aione-session');assert(cookie?.httpOnly);assert(cookie?.secure);
  await page.reload({waitUntil:'networkidle0'});await page.waitForSelector('[data-workspace-import]',{visible:true});
  assert.equal(new URL(page.url()).pathname,'/preview/workspace-v11/index.html');
  const samples=await page.evaluate(async()=>{const r=await fetch('/acceptance-samples/discovery.csv');return {status:r.status,text:await r.text()};});assert.equal(samples.status,200);assert(samples.text.includes('商品链接'));
  const forbidden=await page.evaluate(async()=>{const r=await fetch('/api/v1/selection-workspace/records');return r.status;});assert.equal(forbidden,404);
  await page.locator('[data-workspace-import]').click();
  await (await page.$('[data-import-file]')).uploadFile(fileURLToPath(new URL('../preview-evidence/local-acceptance/discovery.csv',import.meta.url)));
  await page.waitForFunction(()=>document.querySelector('[data-import-text]').value.includes('商品链接'));
  await page.locator('[data-preview]').click();await page.locator('[data-import-confirm]').click();
  await page.waitForFunction(()=>document.querySelector('[data-import-status]').textContent.includes('未成功0行'));
  const importResult=await page.$eval('[data-import-status]',e=>e.textContent);
  await page.locator('dialog [data-close]').click();
  const rows=await page.evaluate(async()=> (await (await fetch('/api/v1/discovery/workspace/sources')).json()).records);
  assert(rows.length>=2);assert(rows.every(r=>r.discoverer===state.account));
  const downloads=fileURLToPath(new URL('../preview-evidence/local-acceptance/downloads/',import.meta.url));await mkdir(downloads,{recursive:true});
  await (await page.createCDPSession()).send('Browser.setDownloadBehavior',{behavior:'allow',downloadPath:downloads});
  await page.locator('[data-workspace-export]').click();
  let csv;for(let i=0;i<30;i++){csv=(await readdir(downloads)).find(n=>n.endsWith('.csv'));if(csv)break;await new Promise(r=>setTimeout(r,100));}
  assert(csv);const exported=await readFile(downloads+csv,'utf8');assert(exported.includes(state.account));assert(exported.includes('99002612099901'));
  await page.screenshot({path:'preview-evidence/local-acceptance/original-login-verified.png',fullPage:true});
  assert.deepEqual(errors,[]);
  const result={normalBrowserLogin:true,secureHttpOnlyCookie:true,identity:identity.body,refresh:true,sampleDownload:true,erpUnavailable:true,importResult,canonicalRows:rows.length,csvDownloaded:csv,errors};
  await writeFile('preview-evidence/local-acceptance/verified.json',JSON.stringify(result,null,2));console.log(JSON.stringify(result));
}finally{await browser.close();}
