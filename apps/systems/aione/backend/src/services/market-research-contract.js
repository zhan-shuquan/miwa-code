import {MARKET_RULES,marketDefaults} from '../../../js/services/market-research.js';
import {safeWebUrl} from '../../../js/services/selection-assessment.js';
export function validateMarketExtras(raw,assetIds){
 const m=marketDefaults(raw),bad=message=>{const e=Error(message);e.statusCode=400;throw e;};
 const text=(v,max=4000)=>String(v??'').slice(0,max),choice=(v,values)=>values.includes(v)?v:bad('市场调研选项无效');
 const link=v=>!v?'':safeWebUrl(v)?text(v,2000):bad('参考链接必须为HTTP或HTTPS');
 const asset=v=>!v?'':assetIds.includes(v)?v:bad('参考资料不属于当前记录');
 const cycle=Object.fromEntries(Object.keys(MARKET_RULES.stages).map(k=>{const a=m.cycle[k];if(!Array.isArray(a)||a.some(n=>!Number.isInteger(n)||n<1||n>12))bad('销售月份必须为1至12月');return [k,[...new Set(a)].sort((a,b)=>a-b)];}));
 if(!Array.isArray(m.painPoints)||m.painPoints.length>100)bad('痛点记录最多100条');
 const painPoints=m.painPoints.map(p=>{if(!p||!/^[-\w]{1,80}$/.test(p.id))bad('痛点标识无效');return {id:p.id,problem:text(p.problem),improvement:text(p.improvement),assetId:asset(p.assetId),url:link(p.url)};});
 if(new Set(painPoints.map(p=>p.id)).size!==painPoints.length)bad('痛点标识重复');
 if(typeof m.assetNotes!=='object'||Array.isArray(m.assetNotes))bad('图文说明格式无效');
 const assetNotes=Object.fromEntries(Object.entries(m.assetNotes).filter(([id])=>assetIds.includes(id)).map(([id,n])=>{if(!n||typeof n!=='object')bad('图文说明格式无效');return [id,{title:text(n.title,300),description:text(n.description),url:link(n.url)}];}));
 return {targetCustomer:text(m.targetCustomer,500),usage:text(m.usage,500),positioning:choice(m.positioning,['',...MARKET_RULES.positioning]),demandDescription:text(m.demandDescription,10000),salesType:choice(m.salesType,['',...MARKET_RULES.salesType]),cycle,inventoryRisk:choice(m.inventoryRisk,['待判断','低','中','高']),cycleNotes:text(m.cycleNotes,1000),painPoints,risks:Object.fromEntries(MARKET_RULES.risks.map(k=>[k,choice(m.risks[k],MARKET_RULES.riskLevels)])),riskNotes:text(m.riskNotes,10000),nextSteps:text(m.nextSteps,10000),assetNotes};
}
