import {sameTestName,sampleCheckUsed} from '../../../js/services/sample-test-links.js';
import {SAMPLE_RULES,sampleDefaults,sampleSkuOptions} from '../../../js/services/sample-testing.js';
import {SAMPLE_GOALS,SAMPLE_DISPOSITIONS} from '../../../js/services/sample-lifecycle.js';
const fail=message=>{const e=Error(message);e.statusCode=400;throw e;};
const text=(v,max=4000)=>String(v??'').slice(0,max);
const numeric=(v,integer=false)=>{if(v==null||v==='')return null;const n=Number(v);if(typeof v==='boolean'||!Number.isFinite(n)||n<0||(integer&&!Number.isInteger(n)))fail('样品数值无效');return n;};
const date=v=>{if(!v)return '';if(!/^\d{4}-\d{2}-\d{2}$/.test(v)||!Number.isFinite(Date.parse(v+'T00:00:00Z'))||new Date(v+'T00:00:00Z').toISOString().slice(0,10)!==v)fail('样品日期无效');return v;};
const id=v=>{if(!/^[-\w\u4e00-\u9fff]{1,100}$/.test(v||''))fail('样品项目标识无效');return v;};
const array=(v,n=100)=>{if(!Array.isArray(v)||v.length>n)fail('样品项目数量超限');return v;};
const choice=(v,options)=>options.includes(v)?v:fail('样品选项无效');
const unique=items=>{if(new Set(items.map(x=>x.id)).size!==items.length)fail('样品项目标识重复');return items;};
export function validateSampleExtras(input,{rules,assetIds=[],previous={},market={},data={},erpSkus=[],methods=[],packaging=[]}={}){
 const s=sampleDefaults(input,data),attachment=v=>{if(v&&!assetIds.includes(v))fail('附件不属于本选品的样品资料');return text(v,100);};
 const detail=v=>({notes:text(v?.notes),assetId:attachment(v?.assetId)});
 const customChecks=unique(array(s.customChecks).map(c=>({id:id(c.id),name:text(c.name,200),status:choice(c.status,rules.checkStatus),...detail(c)})));
 if(customChecks.some(c=>!c.name.trim()||rules.checks.includes(c.id)))fail('自定义测试名称或标识无效');
 for(const c of customChecks){const prior=previous.customChecks?.find(p=>p.id===c.id);if(!prior||prior.name!==c.name){if(rules.checks.some(n=>sameTestName(n,c.name))||customChecks.some(other=>other.id!==c.id&&sameTestName(other.name,c.name)))fail('测试项目名称重复');}}
 for(const c of previous.customChecks||[])if(!customChecks.some(n=>n.id===c.id)&&sampleCheckUsed(c,previous))fail('该测试项目已有结果或历史关联，不能删除');
 const sampleKeys=[...rules.checks,...customChecks.map(c=>c.id)];
 const assetNotes=Object.fromEntries(Object.entries(s.assetNotes||{}).map(([key,v])=>{attachment(key);if(v.testId&&!sampleKeys.includes(v.testId))fail('图片关联测试项目不存在');return [key,{title:text(v.title,300),description:text(v.description),type:choice(v.type||'其他资料',SAMPLE_RULES.imageTypes),testId:text(v.testId,100)}];}));
 const pains=Object.fromEntries(Object.entries(s.painResults||{}).map(([key,v])=>{id(key);const origin=market.painPoints?.find(p=>p.id===key),old=previous.painResults?.[key];if(!origin&&!old)fail('市场痛点关联无效');const edited=!old||['status','notes','assetId','testId','sourceProblem','sourceImprovement'].some(k=>text(v[k])!==text(old[k]));const basis=edited&&origin?{sourceProblem:origin.problem,sourceImprovement:origin.improvement}:old;if(v.testId&&!sampleKeys.includes(v.testId))fail('痛点关联测试项目不存在');return [key,{testId:text(v.testId,100),status:choice(v.status,SAMPLE_RULES.pain),...detail(v),sourceProblem:text(basis?.sourceProblem),sourceImprovement:text(basis?.sourceImprovement)}];}));
 const quotes=unique(array(s.quotes).map(q=>{const quantity=numeric(q.quantity,true);if(!quantity)fail('报价起订数量应为正整数');return {id:id(q.id),quantity,price:numeric(q.price),date:date(q.date),notes:text(q.notes)};}));
 const allowedMethods=new Set(methods.map(m=>m.method)),historic=new Set(previous.methods||[]);
 const method=v=>allowedMethods.has(v)||historic.has(v)?text(v,200):fail('物流方式未启用');
 const transportQuotes=unique(array(s.transportQuotes,30).map(q=>{const quantity=numeric(q.quantity,true);if(!quantity)fail('物流报价数量应为正整数');const amount=numeric(q.amount),billedKg=numeric(q.billedKg);if((amount!=null||billedKg!=null)&&(!String(q.source||'').trim()||!q.date))fail('人工物流报价或计费重量需要来源及日期');return {id:id(q.id),method:method(q.method),quantity,amount,billedKg,currency:choice(q.currency,['CNY','JPY']),source:text(q.source,1000),date:date(q.date),notes:text(q.notes)};}));
 const skuId=text(s.skuId,200);if(skuId&&!sampleSkuOptions(data,erpSkus).some(k=>k.id===skuId)&&skuId!==previous.skuId)fail('实测SKU不属于当前商品');
 const packageMethod=text(s.package.method,200);if(packageMethod&&!packaging.includes(packageMethod)&&packageMethod!==previous.package?.method)fail('包装方式未配置');
 return {goals:[...new Set(array(s.goals,6).map(g=>choice(g,SAMPLE_GOALS)))],goalNotes:text(s.goalNotes),verification:choice(s.verification,['待核实','一致','有差异']),differences:text(s.differences),
 disposition:{type:choice(s.disposition.type,SAMPLE_DISPOSITIONS),...Object.fromEntries(['location','use','retestItems','tracking','notes'].map(k=>[k,text(s.disposition[k])])),...Object.fromEntries(['plannedDate','returnDate','refundDate'].map(k=>[k,date(s.disposition[k])])),returnShipping:numeric(s.disposition.returnShipping),refundAmount:numeric(s.disposition.refundAmount)},
 lifecycle:structuredClone(previous.lifecycle||{events:[],completion:null}),
 unitPrice:numeric(s.unitPrice),shipping:numeric(s.shipping),purchaseDate:date(s.purchaseDate),expectedDate:date(s.expectedDate),purchaseUrl:text(data.sourceUrl||s.purchaseUrl,2000),buyer:text(s.buyer,100),purchaseNotes:text(s.purchaseNotes),color:text(s.color,500),style:text(s.style,500),skuId,otherParameters:text(s.otherParameters),
 package:{...Object.fromEntries(['length','width','height','weight'].map(k=>[k,numeric(s.package[k])])),method:packageMethod,notes:text(s.package.notes)},
 checkNotes:Object.fromEntries(rules.checks.map(k=>[k,detail(s.checkNotes?.[k])])),customChecks,assetNotes,painResults:pains,quotes,transportQuotes,methods:[...new Set(array(s.methods,30).map(method))],listing:choice(s.listing,SAMPLE_RULES.listing),supplierFix:text(s.supplierFix),logisticsFix:text(s.logisticsFix),recheck:text(s.recheck),recheckDate:date(s.recheckDate),owner:text(s.owner,100),acceptanceDate:date(s.acceptanceDate)};
}
export function sampleLinkedAssetIds(s={}){return [...Object.values(s.checkNotes||{}),...(s.customChecks||[]),...Object.values(s.painResults||{})].map(x=>x.assetId).filter(Boolean);}
