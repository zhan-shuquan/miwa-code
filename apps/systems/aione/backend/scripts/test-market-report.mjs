import assert from 'node:assert/strict';
import pg from 'pg';import sharp from 'sharp';import {mkdir,writeFile} from 'node:fs/promises';import {resolve} from 'node:path';
import {assessmentValue} from '../../js/services/selection-assessment.js';
import {MARKET_RULES,businessDate} from '../../js/services/market-research.js';
import {validateMarketExtras} from '../src/services/market-research-contract.js';
assert.equal(businessDate(new Date('2026-11-30T16:00:00Z')),'2026-12-01');
assert.throws(()=>validateMarketExtras({cycle:{sales:[13]}},[]));
assert.equal(validateMarketExtras({},[]).risks['日本销售合规风险'],'待核实');
if(process.env.AIONE_MARKET_REPORT_API_TEST!=='1'){console.log('PASS market report contract');process.exit(0);}
const base='http://127.0.0.1:8765',db=new pg.Client({connectionString:'postgres://aione_test:isolated-local-test-only@127.0.0.1:15432/aione_selection'});await db.connect();
const login=async account=>{const r=await fetch(base+'/__preview/login',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({account})});assert(r.ok);return r.headers.get('set-cookie').split(';')[0];};
const owner=await login('employeeA'),other=await login('employeeB');
const api=async(path,method='GET',body,cookie=owner,status=200)=>{const r=await fetch(base+'/api/v1/selection-workspace'+path,{method,headers:{cookie,'content-type':'application/json'},...(body?{body:JSON.stringify(body)}:{})});assert.equal(r.status,status,await r.clone().text());return r.headers.get('content-type')?.includes('application/json')?r.json():Buffer.from(await r.arrayBuffer());};
try{
 const boot=await api('/bootstrap');let r=await api('/records','POST',{requestKey:crypto.randomUUID(),data:{item_name:'【演示】冬季桌面收纳袋',shortNameManual:true,custom_商品长标题中文:'精品市场调研报告演示，非真实市场数据',custom_单个采购价:5,custom_单个净重g:100,custom_套装数量:1,custom_国际物流方式:'空运大件（普货）',custom_中国包装方式:'原装',custom_日本包装物:'A4信封',custom_日本发货尺寸:'3cm厚',custom_实际售价:2980,selectionRationale:'演示：对比做工与收纳便利性后，建议先补充样品测试。'}},owner,201);const path='/records/'+encodeURIComponent(r.id);
 await db.query("UPDATE product_opportunities SET selection_workspace=jsonb_set(selection_workspace,'{demo}','true') WHERE id=$1",[r.id]);
 const image=async(label,color)=>sharp(Buffer.from(`<svg width="640" height="420"><rect width="640" height="420" fill="${color}"/><rect x="195" y="105" width="250" height="220" rx="30" fill="#f5f0df"/><path d="M240 115 Q320 20 400 115" stroke="#356850" stroke-width="14" fill="none"/><text x="320" y="375" text-anchor="middle" font-size="23" fill="#285540">${label} - DEMO ONLY</text></svg>`)).png().toBuffer();
 const product=await api(path+'/assets','POST',{filename:'demo-product.png',base64:(await image('MIWA '+Date.now(),'#dbe8df')).toString('base64')});
 const reference=await api(path+'/assets','POST',{kind:'market',filename:'demo-competitor.png',base64:(await image('REFERENCE','#e5e8e2')).toString('base64')});
 r=await api(path);const v=assessmentValue(r),m=v.market;Object.assign(m,{platforms:[boot.researchChannels[0].channel_code],keyword:'収納 ポーチ',targetCustomer:'演示：希望整理小物的家庭用户',usage:'演示：书桌、床头及出行收纳',positioning:'品质型',demandDescription:'演示：关注收纳便利、清洁及耐用性。需要真实调查进一步验证。',salesType:'季节性商品',cycle:{research:[7,8],procurement:[8,9],launch:[9,10],sales:[10,11,12,1,2],peak:[11,12,1],clearance:[2,3]},inventoryRisk:'中',cycleNotes:'演示：10月至次年2月销售；月份不代表已确定采购计划。',demand:'中',competition:'高',advantages:['品质优势','差异化'],recommendation:'继续观察',nextSteps:'演示：核实材质、检查样品做工，核实日本销售合规要求。',riskNotes:'演示：竞争强度及库存压力需要结合真实销量核实。'});
 m.risks['市场竞争风险']='高风险';m.risks['季节库存风险']='中风险';m.risks['国际物流风险']='低风险';
 m.competitors=[1980,2980,3980].map((price,i)=>({id:crypto.randomUUID(),name:'演示竞品'+(i+1),platform:boot.researchChannels[i]?.channel_code||'',price,rating:Number((4.1+i/10).toFixed(1)),reviews:100+i*40,sales:i===0?null:200+i*30,url:'https://example.invalid/demo/'+i,dataSource:'演示构造数据，非实际平台采集',researchDate:businessDate(),sellingPoints:'演示：多格收纳、可折叠',comparison:i===2?'演示：2件套，不直接与单件等价比较':'演示：单件，尺寸需核对',assetId:reference.id}));
 m.assetNotes[reference.id]={title:'演示竞品参考图',description:'程序绘制的验收占位图，不是实际竞品图片。',url:'https://example.invalid/demo'};
 m.painPoints=[{id:crypto.randomUUID(),problem:'演示：小物难分类',improvement:'演示：核对分隔结构与日文说明',assetId:reference.id,url:'https://example.invalid/review'}];
 r=await api(path+'/assessments','PUT',{version:r.version,value:v});assert.deepEqual(r.assessments.market.cycle.sales,[1,2,10,11,12]);assert.equal(r.assessments.market.competitors[0].sales,null);
 const sample=JSON.stringify(r.assessments.sample),data=JSON.stringify(r.data);const evidence=async()=>Number((await db.query('SELECT count(*) FROM work_evidence WHERE related_object_id=$1',[r.id])).rows[0].count);const before=await evidence();
 const html=await api(path+'/market-report','POST',{format:'html',version:r.version});assert(html.html.includes('演示数据'));assert(html.html.includes('未获得真实销量'));assert(html.html.includes('日本销售合规风险'));
 await api(path+'/market-report','POST',{format:'html',version:r.version},other,404);
 const pdf=await api(path+'/market-report','POST',{format:'pdf',version:r.version});const bytes=await api(path+'/assets/'+pdf.assetId);assert.equal(bytes.toString('ascii',0,5),'%PDF-');await api(path+'/assets/'+pdf.assetId,'GET',null,other,404);
 const again=await api(path+'/market-report','POST',{format:'pdf',version:r.version});assert.equal(again.assetId,pdf.assetId,'same content reuses PDF version');assert.equal(await evidence(),before,'report does not count another research completion');
 const fresh=await api(path);assert.equal(JSON.stringify(fresh.data),data);assert.equal(JSON.stringify(fresh.assessments.sample),sample);assert(!fresh.assets.some(a=>a.id===pdf.assetId));assert.equal(fresh.marketReports.length,1);
 const out=resolve(process.env.AIONE_REPORT_OUTPUT||'../../../../../output/market-report-20261130');await mkdir(out,{recursive:true});await writeFile(resolve(out,'demo-market-report.pdf'),bytes);await writeFile(resolve(out,'demo-market-report.html'),html.html);await writeFile(resolve(out,'acceptance.json'),JSON.stringify({id:r.id,selectionNo:r.selectionNo,pdf,checks:['structured cross-year months','null sales preserved','html preview','PDF generation','repeat export dedup','attachment access isolation','sample and product data unchanged','no additional work evidence']},null,2));console.log(JSON.stringify({passed:true,id:r.id,selectionNo:r.selectionNo,pdf,out},null,2));
}finally{await db.end();}
