import {syncSamplePurchaseTask,protectPurchasedSample} from './sample-purchase-task.js';
import {fingerprint} from './selection-intake-contract.js';
import {validateMarketExtras} from './market-research-contract.js';
import {validateSampleExtras} from './sample-testing-contract.js';
import {linkSampleSources} from '../../../js/services/sample-test-links.js';
import {sampleChecks} from '../../../js/services/sample-testing.js';
import {applySampleAction} from './sample-lifecycle-actions.js';
import {isDeepStrictEqual} from 'node:util';
import {ASSESSMENT_RULES,assessmentValue,safeWebUrl} from '../../../js/services/selection-assessment.js';
import {recordSelectionWork} from './selection-workflow.js';
const invalid=message=>{const e=Error(message);e.statusCode=400;throw e;};
const text=(v,n=4000)=>String(v??'').slice(0,n);
const choice=(v,options)=>options.includes(v)?v:invalid('调研或测试状态无效');
const number=(v,integer=false)=>{if(v===''||v==null)return null;if(typeof v==='boolean'||!Number.isFinite(Number(v))||Number(v)<0||(integer&&!Number.isInteger(Number(v))))invalid('数值应为有效非负数');return Number(v);};
const date=v=>{if(!v)return '';const parsed=new Date(v+'T00:00:00Z');if(!/^\d{4}-\d{2}-\d{2}$/.test(v)||!Number.isFinite(parsed.getTime())||parsed.toISOString().slice(0,10)!==v)invalid('日期无效');return v;};
export function assessmentRules(snapshot){return snapshot.selectionAssessmentRules||ASSESSMENT_RULES;}
export function researchChannels(snapshot){return (snapshot.selectionChannels||[]).filter(c=>c.enabled!==false&&c.enabled!==0&&c.source_kind==='market'&&(c.research_enabled==null?c.channel_group==='日本电商／热销排行榜':Boolean(c.research_enabled))&&safeWebUrl(c.official_url));}
export function validateAssessment(input,previous,channels,rules,assetIds,sampleContext={}){
 if(!input||typeof input!=='object'||!input.market||!input.sample)invalid('补充资料格式无效');
 if(input.market.required!=null&&typeof input.market.required!=='boolean')invalid('调研目标必须为布尔值');
 const m={...previous.market,...input.market,required:typeof input.market.required==='boolean'?input.market.required:previous.market.required},s=input.sample,known=new Set(channels.map(c=>c.channel_code));
 const historic=new Set([...(previous.market.platforms||[]),...previous.market.competitors.map(c=>c.platform)]);
 const platform=p=>!p||known.has(p)||historic.has(p)?text(p,100):invalid('平台未启用');
 if(!Array.isArray(m.platforms)||!Array.isArray(m.advantages)||!Array.isArray(m.competitors)||m.competitors.length>100)invalid('竞品最多100条');
 const competitors=m.competitors.map(c=>{if(!c||!/^[-\w]{1,80}$/.test(c.id))invalid('竞品标识无效');const url=text(c.url,2000);if(url&&!safeWebUrl(url))invalid('商品链接必须为HTTP或HTTPS');if(c.assetId&&!assetIds.includes(c.assetId))invalid('参考图片不属于本记录的市场附件');return {name:text(c.name,500),rating:number(c.rating),sales:number(c.sales,true),sellingPoints:text(c.sellingPoints),dataSource:text(c.dataSource,2000),researchDate:date(c.researchDate),comparison:text(c.comparison,2000),id:c.id,url,platform:platform(c.platform),price:number(c.price),reviews:number(c.reviews,true),assetId:text(c.assetId,80)};});
 if(new Set(competitors.map(c=>c.id)).size!==competitors.length)invalid('竞品标识重复');
 const quantity=number(s.quantity,true);if(quantity==null||quantity<1)invalid('样品数量必须为正整数');
 return {market:{required:m.required,...validateMarketExtras(m,assetIds),platforms:[...new Set(m.platforms.map(platform))],keyword:text(m.keyword,500),competitors,demand:choice(m.demand,rules.demand),competition:choice(m.competition,rules.competition),recommendation:choice(m.recommendation,rules.recommendation),advantages:[...new Set(m.advantages.map(v=>choice(v,rules.advantages)))]},
 sample:{...validateSampleExtras(s,{rules,previous:previous.sample,market:m,...sampleContext}),required:s.required===true,quantity,purchase:choice(s.purchase,rules.purchase),arrivalDate:date(s.arrivalDate),weight:number(s.weight),dimensions:text(s.dimensions,1000),material:text(s.material,1000),checks:Object.fromEntries(rules.checks.map(k=>[k,choice(s.checks?.[k]||'待测试',rules.checkStatus)])),issues:text(s.issues,10000),result:choice(s.result,rules.result),testDate:date(s.testDate),notes:text(s.notes,10000)},rationale:text(input.rationale,20000)};
}
export function mountSelectionAssessment(router,{run,tx,row,view,config,event,actor,person,canAssign=()=>false,employees}){
 router.put('/records/:id/assessments',run(async(req,res)=>{
  const result=await tx(async c=>{
   const r=await row(req,req.params.id,c,true),ws=r.selection_workspace;
   if(r.archived_at){const e=Error('归档记录只读');e.statusCode=409;throw e;}
   if(r.record_version!==Number(req.body.version)){const e=Error('记录已被修改，请重新打开后保存');e.statusCode=409;throw e;}
   const snapshot=await config('erp'),rules=assessmentRules(snapshot),old=assessmentValue(ws,rules);
   const next=validateAssessment(req.body.value,old,researchChannels(snapshot),rules,ws.researchAssetIds||[],{assetIds:ws.sampleAssetIds||[],data:ws.data,erpSkus:ws.erpResult?.skus||[],methods:snapshot.settings.logistics.filter(m=>m.enabled),packaging:snapshot.settings.fees.filter(f=>f.enabled&&f.category==='中国包装').map(f=>f.fee_key)});
   for(const check of old.sample.customChecks.filter(c=>!next.sample.customChecks.some(n=>n.id===c.id))){
    const evidenceId='selection-work:'+fingerprint([r.id,'sample-tested',check.id].join(':'));
    if((await c.query('SELECT id FROM work_evidence WHERE id=$1',[evidenceId])).rowCount)invalid('该项目有历史测试成果，不能删除');
   }
   linkSampleSources(next.market,next.sample,sampleChecks(next.sample,rules));
   for(const key of ['owner','buyer']){
    const chosen=next.sample[key];
    if(chosen&&chosen!==old.sample[key]&&chosen!==person(req)){
     if(!canAssign(req)||(await employees.eligible()).every(e=>e.id!==chosen)){const e=Error('无权调整样品负责人或采购人员');e.statusCode=403;throw e;}
    }
    // An unassigned purchase stays unassigned; saving is not an assignment.
   }
   // Existing config storage; opt-in, never infer a buyer from the person saving.
   // The preset is applied only after ordinary assignment validation, and only
   // for an active buyer who already has access to this business object.
   const grants=(await c.query("SELECT value FROM selection_workspace_config WHERE key='pool-grants'")).rows[0]?.value||{};
   if(next.sample.required&&!next.sample.buyer&&!old.sample.buyer){
    const preset=(await c.query("SELECT value FROM selection_workspace_config WHERE key='sample-purchase-responsibility'")).rows[0]?.value;
    const buyer=preset?.enabled===true&&preset?.buyerPersonId;
    if(buyer&&(await employees.eligible()).some(e=>e.id===buyer)&&(buyer===r.owner_person_id||grants[buyer]?.manage===true))next.sample.buyer=buyer;
   }
   protectPurchasedSample(old.sample,next.sample);
   const employeeName=(await employees.eligible()).find(e=>e.id===person(req))?.display_name||'';
   applySampleAction(next.sample,old.sample,req.body.sampleAction,{id:person(req)||actor(req),name:employeeName});
   const cleanOld={market:old.market,sample:{...old.sample},rationale:old.rationale};delete cleanOld.sample.testedBy;delete cleanOld.sample.testedAt;
   const eligibleBuyer=!!next.sample.buyer&&(await employees.eligible()).some(e=>e.id===next.sample.buyer)&&(next.sample.buyer===r.owner_person_id||grants[next.sample.buyer]?.manage===true);
   if(typeof ws.assessments?.market?.required==='boolean'&&isDeepStrictEqual(cleanOld,next)){
    await syncSamplePurchaseTask(c,r,person(req),{eligibleBuyer});
    return view(r);
   }
   const now=new Date().toISOString(),changedTest=!isDeepStrictEqual({...old.sample,testedBy:undefined,testedAt:undefined},{...next.sample,testedBy:undefined,testedAt:undefined});
   const sample={...next.sample,...(old.sample.testedBy?{testedBy:old.sample.testedBy,testedAt:old.sample.testedAt}:{}),...(changedTest?{testedBy:actor(req),testedAt:now}:{})};
   const assessments={schemaVersion:1,market:next.market,sample,createdBy:ws.assessments?.createdBy||actor(req),createdAt:ws.assessments?.createdAt||now,updatedBy:actor(req),updatedAt:now};
   const updated=(await c.query('UPDATE product_opportunities SET selection_workspace=$2,record_version=record_version+1,updated_at=now() WHERE id=$1 RETURNING *',[r.id,JSON.stringify({...ws,assessments,data:next.rationale===String(ws.data.selectionRationale||'')?ws.data:{...ws.data,selectionRationale:next.rationale}})])).rows[0];
   await event(c,req,updated,'update-assessments',{market:!isDeepStrictEqual(old.market,next.market),sample:changedTest});
   await syncSamplePurchaseTask(c,updated,person(req),{eligibleBuyer});
   const work=async(action,occurrence,detail={})=>recordSelectionWork(c,updated,action,{personId:person(req),occurrence,detail,workItemId:action==='sample-purchased'?'selection-sample-purchase:'+r.id:null});
   for(const competitor of next.market.competitors)if(!old.market.competitors.some(v=>v.id===competitor.id))await work('competitor-added',competitor.id,{competitorId:competitor.id});
   if(next.market.recommendation!=='待调研'&&old.market.recommendation==='待调研')await work('market-completed','first',{conclusion:next.market.recommendation});
   for(const sampleAction of next.sample.lifecycle.events.filter(e=>!old.sample.lifecycle.events.some(previous=>previous.id===e.id))){const action={'purchase-confirmed':'sample-purchased','receipt-confirmed':'sample-received','inspection-confirmed':'sample-inspected','test-confirmed':'sample-completed','retest-confirmed':'sample-rechecked','return-requested':'sample-return-requested','return-shipped':'sample-return-shipped','refund-received':'sample-refund-received','disposition-completed':'sample-disposition-completed'}[sampleAction.type];if(!action||sampleAction.correctionOf||sampleAction.automatic&&old.sample.lifecycle.events.some(e=>e.type===sampleAction.type)||!sampleAction.date&&['purchase-confirmed','receipt-confirmed'].includes(sampleAction.type))continue;await work(action,['return-shipped','refund-received'].includes(sampleAction.type)?sampleAction.cycle:['purchase-confirmed','receipt-confirmed','inspection-confirmed'].includes(sampleAction.type)?'first':sampleAction.id,{sampleAction});}
   for(const key of rules.checks)if(['通过','异常'].includes(next.sample.checks[key])&&!['通过','异常'].includes(old.sample.checks[key]))await work('sample-tested',key,{check:key,status:next.sample.checks[key]});
   for(const check of next.sample.customChecks)if(['通过','异常'].includes(check.status)&&!old.sample.customChecks?.some(v=>v.id===check.id&&['通过','异常'].includes(v.status)))await work('sample-tested',check.id,{check:check.name,status:check.status});
   for(const key of rules.checks)if(next.sample.checks[key]==='异常'&&old.sample.checks[key]!=='异常')await work('sample-abnormal',key,{check:key});
   for(const check of next.sample.customChecks)if(check.status==='异常'&&!old.sample.customChecks?.some(v=>v.id===check.id&&v.status==='异常'))await work('sample-abnormal',check.id,{check:check.name});
   return view(await row(req,r.id,c));
  });res.json(result);
 }));
}
