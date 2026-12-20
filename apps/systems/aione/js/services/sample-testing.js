import {lifecycleDefaults,SAMPLE_PHOTO_CATEGORIES} from './sample-lifecycle.js';
export const SAMPLE_RULES=Object.freeze({
 listing:['待判断','建议上架','整改后上架','暂缓上架','不建议上架'],
 pain:['待验证','已改善','未改善','存在新问题','不适用'],
 imageTypes:[...new Set([...SAMPLE_PHOTO_CATEGORIES,'实物整体','商品结构','材质细节','实际使用','商品测量','发货包装','商品缺陷','检测报告','其他资料'])],
});
export function sampleDefaults(s={},data={}){
 const skuId=s.skuId||((data.skus||[]).length===1?String(data.skus[0].supplierSkuId||data.skus[0].code||data.skus[0].id):'');
 return lifecycleDefaults({
 unitPrice:sampleSkuReferencePrice(data,skuId)??data.custom_单个采购价??null,shipping:0,purchaseDate:'',expectedDate:'',purchaseUrl:data.sourceUrl||'',buyer:'',purchaseNotes:'',
 color:'',style:'',skuId,otherParameters:'',
 checkNotes:{},customChecks:[],assetNotes:{},painResults:{},quotes:[],transportQuotes:[],methods:[],
 listing:'待判断',supplierFix:'',logisticsFix:'',recheck:'',recheckDate:'',owner:'',acceptanceDate:'',...s,
 package:{length:null,width:null,height:null,weight:null,method:'',notes:'',...s.package},
});}
export function sampleChecks(s,rules){return [...rules.checks.map(key=>({id:key,name:key,status:s.checks[key]||'待测试',...(s.checkNotes?.[key]||{})})),...(s.customChecks||[])];}
export function samplePainRows(m,s){const live=m.painPoints||[];return [...live.map(p=>({...p,...(s.painResults?.[p.id]||{}),id:p.id,problem:p.problem,improvement:p.improvement,sourceAssetId:p.assetId,sourceChanged:!!s.painResults?.[p.id]&&(s.painResults[p.id].sourceProblem!==p.problem||s.painResults[p.id].sourceImprovement!==p.improvement)})),...Object.entries(s.painResults||{}).filter(([id])=>!live.some(p=>p.id===id)).map(([id,v])=>({...v,id,problem:v.sourceProblem,improvement:v.sourceImprovement,removed:true}))];}
export function lowestQuote(s){return (s.quotes||[]).filter(q=>Number(q.quantity)>0&&q.price!=null&&q.price!==''&&Number(q.price)>=0).sort((a,b)=>a.price-b.price)[0]||null;}
export function sampleReference(d,s){return {originalWeight:d.custom_单个净重g??null,measuredWeight:s.weight??null,weightDifference:s.weight!=null&&d.custom_单个净重g!=null?Number(s.weight)-Number(d.custom_单个净重g):null,originalMaterial:d.custom_主要材质1||'',originalPackaging:d.custom_中国包装方式||'',skuCount:d.skus?.length||0};}
// Preserve the existing correlation key; use the same readable label in form and report.
export function sampleSkuOptions(data,erpSkus=[]){
 const rows=(data.skus||[]).filter(k=>k.selected!==false&&(k.supplierSkuId||k.code||k.id)).map(k=>({id:String(k.supplierSkuId||k.code||k.id),label:k.name||k.supplierSkuName||k.spec||k.originalName||Object.values(k.attributeValues||{}).filter(Boolean).join(' / ')||k.code||k.id}));
 for(const k of erpSkus){const id=String(k.custom_miwa_supplier_sku_id||k.name||'');if(id&&!rows.some(r=>r.id===id))rows.push({id,label:k.specNameZh||k.specNameJa||k.name||id});}
 return rows;
}
export function sampleSkuLabel(data,id){if(!id)return '';const matches=sampleSkuOptions(data).filter(k=>k.id===String(id));return matches.length===1?matches[0].label:String(id);}

// A SKU quote is a reference; never replace a recorded transaction price.
export function sampleSkuReferencePrice(data,id){
 const rows=(data.skus||[]).filter(k=>String(k.supplierSkuId||k.code||k.id)===String(id));
 if(!id||rows.length!==1)return null;
 const raw=rows[0].cost;
 return raw!=null&&raw!==''&&Number.isFinite(Number(raw))&&Number(raw)>=0?Number(raw):null;
}
export function applySampleSkuReference(sample,data){
 const reference=sampleSkuReferencePrice(data,sample.skuId);
 if((sample.unitPrice==null||sample.unitPrice==='')&&reference!=null)sample.unitPrice=reference;
 return reference;
}
