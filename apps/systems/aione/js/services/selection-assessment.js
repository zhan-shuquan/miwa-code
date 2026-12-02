import {marketDefaults,marketRequired} from './market-research.js';
import {sampleDefaults,sampleChecks} from './sample-testing.js';
// Selection extensions share record identity; none of these facts alter costing.
export const ASSESSMENT_RULES=Object.freeze({
 demand:['待判断','高','中','低'],competition:['待判断','高','中','低'],
 recommendation:['待调研','推荐选品','继续观察','不推荐'],
 advantages:['价格优势','功能优势','外观设计','品质优势','季节需求','差异化'],
 purchase:['未采购','已采购','已发货','已到货'],
 checks:['外观与做工','材质与质量','规格一致性','功能测试','使用体验','包装完整性','与采购资料一致性'],
 checkStatus:['待测试','通过','异常','不适用'],result:['待测试','通过','不通过','待改进'],
});
export function assessmentValue(record={},rules=ASSESSMENT_RULES){
 const a=record.assessments||{},d=record.data||{};
 const legacyCompetitors=(d.referenceLinks||[]).map((url,i)=>({id:'legacy-'+i,url,price:d.referencePrices?.[i]??(i===0?d.marketReferencePrice:null),platform:'',reviews:null,assetId:''})).filter(c=>c.url||c.price!=null);
 const required=marketRequired({competitors:legacyCompetitors,...a.market},record.marketAssets||record.researchAssetIds||[])||(typeof a.market?.required!=='boolean'&&!!String(d.selectionRationale||'').trim());
 return {market:marketDefaults({platforms:[],keyword:'',demand:rules.demand[0],competition:rules.competition[0],recommendation:rules.recommendation[0],advantages:[],
  competitors:legacyCompetitors,...a.market,required}),
  sample:sampleDefaults({required:false,quantity:1,purchase:rules.purchase[0],arrivalDate:'',weight:null,dimensions:'',material:'',checks:Object.fromEntries(rules.checks.map(k=>[k,'待测试'])),issues:'',result:'待测试',testDate:'',notes:'',...a.sample},d),
  rationale:d.selectionRationale||''};
}
export function marketSummary(m,assets=[]){
 const prices=m.competitors.map(c=>c.price).filter(v=>v!==''&&v!=null&&Number.isFinite(Number(v))&&Number(v)>0).map(Number);
 return {count:m.competitors.length,min:prices.length?Math.min(...prices):null,max:prices.length?Math.max(...prices):null,average:prices.length?prices.reduce((a,b)=>a+b,0)/prices.length:null,attachments:assets.length,conclusion:m.recommendation};
}
export function sampleSummary(s,assets=[],rules=ASSESSMENT_RULES){
 const values=sampleChecks(s,rules).map(c=>c.status),na=values.filter(v=>v==='不适用').length,passed=values.filter(v=>v==='通过').length,abnormal=values.filter(v=>v==='异常').length;
 const done=passed+abnormal,total=values.length-na;
 return {done,total,na,passed,abnormal,percent:total?Math.round(done/total*100):0,attachments:assets.length};
}
export function safeWebUrl(value){try{const u=new URL(value);return ['http:','https:'].includes(u.protocol)?u.href:'';}catch{return '';}}
export function channelSearch(channel,keyword){
 const template=channel.search_url_template;
 return template?.includes('{query}')?safeWebUrl(template.replaceAll('{query}',encodeURIComponent(keyword))):safeWebUrl(channel.official_url);
}
