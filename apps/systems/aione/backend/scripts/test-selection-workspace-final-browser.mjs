import assert from 'node:assert/strict';
import puppeteer from 'puppeteer-core';
import ExcelJS from 'exceljs';
import sharp from 'sharp';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import path from 'node:path';
const base=process.env.SELECTION_PREVIEW_URL||'http://127.0.0.1:8781';
const dir=await mkdtemp(path.join(tmpdir(),'aione-pr269-import-'));
const browser=await puppeteer.launch({executablePath:'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',headless:true,args:['--no-sandbox']});
try{
 const page=await browser.newPage();page.on('response',async r=>{if(/pool\/(preflight|collect)$/.test(r.url()))console.log(r.status(),await r.text());});page.on('pageerror',e=>console.log('JS',e.message));await page.setViewport({width:1440,height:1000});await page.goto(base+'/__preview/as/86000');await page.waitForSelector('[data-selection-scope=all]');await page.click('[data-selection-scope=all]');
 await page.click('[data-flow-key=confirmed]');await page.waitForSelector('[data-object-id="assignment-test-9"]');assert.equal(await page.$$eval('article[data-object-id]',els=>els.length),1);
 await page.click('[data-flow-key=confirmed]');
 await page.click('.miwa-flow-children summary');assert.equal(await page.$eval('.miwa-flow-children',e=>e.open),false);
 await page.reload();await page.waitForSelector('.miwa-flow-children');assert.equal(await page.$eval('.miwa-flow-children',e=>e.open),false);await page.click('.miwa-flow-children summary');
 await page.click('a[href="#/product-home?view=entry&new=1"]');await page.waitForFunction(()=>document.body.innerText.includes('市场调研'));assert.match(page.url(),/new=1/);
 await page.goto(base+'/#/product-home?view=entry&scope=all');await page.waitForSelector('[data-intake]');
 const book=new ExcelJS.Workbook(),sheet=book.addWorksheet('1688原始表格格式');sheet.addRow(['商品标题','商品ID','商品链接','平台','商品价格']);
 const offer='999'+Date.now()+'123456789',title='【合成验收】1688原表含图片';sheet.addRow([title,offer,'https://detail.1688.com/offer/'+offer+'.html','1688',12.5]);
 const buffer=await sharp(Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="320" height="120"><rect width="320" height="120" fill="#176b4d"/><text x="10" y="60" fill="white" font-size="12">SYNTHETIC ${offer}</text></svg>`)).png().toBuffer();sheet.addImage(book.addImage({buffer,extension:'png'}),{tl:{col:5,row:1},ext:{width:40,height:40}});
 const file=path.join(dir,'synthetic-1688.xlsx');await book.xlsx.writeFile(file);
 for(const expected of ['加入 1 条','重复 1 条']){
  await page.click('[data-intake]');await page.waitForSelector('dialog input[type=file]');await (await page.$('dialog input[type=file]')).uploadFile(file);await page.waitForFunction(()=>document.querySelector('dialog [role=status]')?.textContent.includes('请先检查数据'));await page.click('dialog [data-preview]');
  await page.waitForSelector('dialog [data-collect]:not([hidden]):not([disabled])');await page.click('dialog [data-collect]');await page.waitForFunction(text=>document.querySelector('dialog [role=status]')?.textContent.includes(text),{},expected);await page.waitForSelector('dialog [data-cancel]:not([disabled])');await page.click('dialog [data-cancel]');await page.waitForFunction(()=>!document.querySelector('dialog'));
 }
 const records=await page.evaluate(()=>fetch('/api/v1/selection-workspace/pool/records?scope=all').then(r=>r.json()));const imports=records.items.filter(r=>r.source?.platformId===offer);
 assert.equal(imports.length,1);assert.equal(imports[0].selector,'86000');assert.equal(imports[0].referencePrice,12.5);assert.equal(imports[0].assets.length,1);assert(imports[0].selectionNo);
 console.log('PASS real browser header XLSX intake (synthetic original-format embedded image/long ID/price), replay dedup, owner attribution, phase filter/collapse memory and original full new workspace.');
}finally{await browser.close();await rm(dir,{recursive:true,force:true});}
