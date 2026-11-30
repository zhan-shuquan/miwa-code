import puppeteer from 'puppeteer-core';
let active=0;
export async function htmlPdf(html){
 if(active>=2){const e=Error('报告正在生成，请稍后重试');e.statusCode=429;throw e;}active++;
 let browser;
 try{browser=await puppeteer.launch({executablePath:process.env.AIONE_REPORT_CHROMIUM||'/usr/bin/chromium',headless:true,args:process.platform==='linux'?['--no-sandbox','--disable-dev-shm-usage']:[]});
 const page=await browser.newPage();await page.setJavaScriptEnabled(false);await page.setRequestInterception(true);page.on('request',r=>r.url().startsWith('data:')||r.url()==='about:blank'?r.continue():r.abort());
 await page.setContent(html,{waitUntil:'load',timeout:30000});return Buffer.from(await page.pdf({format:'A4',printBackground:true,preferCSSPageSize:true,displayHeaderFooter:true,headerTemplate:'<span></span>',footerTemplate:'<div style="font-size:9px;width:100%;text-align:center;color:#6b7b73">MIWA · <span class="pageNumber"></span> / <span class="totalPages"></span></div>',timeout:30000}));
 }finally{try{if(browser)await browser.close();}finally{active--;}}
}
