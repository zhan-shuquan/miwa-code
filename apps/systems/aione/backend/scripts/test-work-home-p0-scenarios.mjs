import assert from 'node:assert/strict';
import {readFile,writeFile,mkdir} from 'node:fs/promises';
import puppeteer from 'puppeteer-core';
const config=JSON.parse(await readFile(process.env.WORK_HOME_GATEWAY_CONFIG,'utf8'));
const base=process.env.WORK_HOME_PREVIEW_URL;
if(!config.origins.includes(base)||!/^https:\/\/[a-z-]+\.trycloudflare\.com$/.test(base))throw Error('Explicit isolated public preview required');
// HTML textarea normalizes pasted CRLF to LF; compare exactly with that input.
const sourceText=(await readFile(process.env.WORK_HOME_ACCEPTANCE_TEXT,'utf8')).replace(/\r\n?/g,'\n');
const browser=await puppeteer.launch({executablePath:process.env.CHROME_PATH||'C:/Program Files/Google/Chrome/Application/chrome.exe',headless:true});
const result={production:false,physicalMobile:false,origin:base,scenarios:[],errors:[]};
async function open(actor,width){const context=await browser.createBrowserContext(),page=await context.newPage();await page.setViewport({width,height:900,isMobile:width<500,hasTouch:width<500});page.on('pageerror',e=>result.errors.push(e.message));await page.goto(base+'/__gate#ticket='+config.accounts[actor].ticket,{waitUntil:'networkidle0'});await page.waitForSelector('[data-work-manual-create]');return page;}
async function detail(page,id){return page.evaluate(async id=>(await fetch('/api/v1/work-home/'+id+'/execution')).json(),id);}
async function record(page,{title,summary,uri}){await page.click('[data-work-toggle="evidence"]');for(const [name,value] of Object.entries({title,summary,evidenceUri:uri||''}))await page.$eval(`[data-work-evidence-form] [name="${name}"]`,(el,value)=>{el.value=value;el.dispatchEvent(new Event('input',{bubbles:true}));},value);await page.click('[data-work-evidence-form] [type="submit"]');await page.waitForFunction(title=>[...document.querySelectorAll('.miwa-work-evidence p')].some(e=>e.textContent===title),{},title);}
try{
  const desktop=await open(0,1440),mobile=await open(0,390),other=await open(1,1440);
  const cases=[{key:'A',home:'business-home',source:'p0-source-a',title:'【隔离验收A】AIONE建设：方案与决定',text:sourceText,link:config.references.a,titleOfLink:'现有AIONE开发计划（真实Drive引用）',steps:['整理方案与GPT成果','核验Drive原文与交互预览','实体手机继续验收']},{key:'B',home:'product-home',source:'w1',title:'【隔离验收B】乐天新品上架资料整理',text:'【隔离测试资料，非正式上架内容】\n标题：隔离样例商品\n文案：验证标题、文案、图片引用与HTML成果完整保存。\n<section><h1>隔离样例商品</h1><p>保留HTML原文，不执行脚本。</p></section>',link:config.references.b,titleOfLink:'现有商品验收资料（真实Drive引用）',steps:['关联既有选品上下文','保存标题文案HTML及图片引用','实体手机继续核验，禁止发布乐天']}];
  for(const c of cases){
    await desktop.goto(base+'/?acceptance='+c.key+'#/work-mine',{waitUntil:'networkidle0'});await desktop.waitForSelector('[data-work-manual-create]');await desktop.click('[data-work-manual-create]');await desktop.waitForSelector('dialog[open] [name="content"]');await desktop.type('dialog[open] [name="content"]',c.title);await desktop.select('dialog[open] [name="homeId"]',c.home);await desktop.select('dialog[open] [name="sourceWorkId"]',c.source);await desktop.click('dialog[open] [type="submit"]');await desktop.waitForSelector('[data-work-plan-form]');
    const id=new URLSearchParams(new URL(desktop.url()).hash.split('?')[1]).get('workId');assert(id);
    for(const [index,text] of c.steps.entries()){await desktop.click(index===1?'[data-step-child]':'[data-step-add]');await desktop.type('[data-step-id]:last-child [data-step-text]',text);}
    const current=await desktop.$eval('[data-step-id]:last-child',e=>e.dataset.stepId);await desktop.select('[name="currentStepId"]',current);await desktop.type('[name="nextAction"]','等待实体手机继续：追加一条带手机标记的记录');await desktop.click('[data-work-plan-form] [type="submit"]');await desktop.waitForFunction(()=>document.querySelector('[data-work-plan-form] [data-save-status]')?.textContent.includes('已读取'));
    await desktop.click('[data-work-action="start"]');await desktop.waitForSelector('[data-work-toggle="complete"]');
    await record(desktop,{title:'场景'+c.key+'完整文字成果',summary:c.text});await record(desktop,{title:c.titleOfLink,summary:'只保存已有文件引用，不修改原文件或权限。',uri:c.link});await record(desktop,{title:'工作决定',summary:'保持隔离验收；尚未关联生产主数据，尚未正式启用，不向乐天发布。'});
    const d=await detail(desktop,id);assert.equal(d.workItem.metadata.homeId,c.home);assert.equal(d.evidence.find(e=>e.payload?.title==='场景'+c.key+'完整文字成果').summary,c.text);assert(d.evidence.every(e=>e.personId==='86000'&&(e.createdAt||e.happenedAt)));assert.equal(d.workItem.metadata.workPlan.steps.length,3);if(c.key==='A')assert.equal(d.workItem.metadata.projectId,'p0-isolated-project');else assert.equal(d.workItem.relatedObjectId,'p1');
    const href=await desktop.$eval('.miwa-work-evidence a',e=>e.href);assert.equal(href,c.link);
    await mobile.goto(desktop.url(),{waitUntil:'networkidle0'});await mobile.waitForSelector('[data-work-plan-form]');assert.equal(await mobile.$eval('[name="currentStepId"]',e=>e.value),current);await record(mobile,{title:'手机尺寸浏览器恢复记录',summary:'已通过公网恢复同一工作。此记录不是实体手机验收证据。'});
    await desktop.reload({waitUntil:'networkidle0'});assert((await detail(desktop,id)).evidence.some(e=>e.payload?.title==='手机尺寸浏览器恢复记录'));
    const denied=await other.evaluate(async id=>(await fetch('/api/v1/work-home/'+id+'/execution',{headers:{'x-test-person':'86000'}})).status,id);assert.equal(denied,403);
    result.scenarios.push({scenario:c.key,id,url:desktop.url(),textCharacters:c.text.length,linkedSource:c.source,association:'isolated existing object',driveReferenceSaved:true,otherIdentityDenied:true,status:'in_progress',realBusinessAcceptance:'pending'});
  }
  assert.deepEqual(result.errors,[]);result.passed=true;
  const out=new URL('../../../../../artifacts/work-home-p0/',import.meta.url);await mkdir(out,{recursive:true});await writeFile(new URL('public-scenarios.json',out),JSON.stringify(result,null,2));console.log(JSON.stringify(result));
}finally{await browser.close();}
