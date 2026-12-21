import {sampleLifecycle} from './sample-lifecycle.js';
// Read-only view of existing facts; absent evidence never means completed work.
export function selectionCardProjection(r,{route,assign,claim,date}){
 const d=r.data||{},a=r.assessments||{},p=r.pricing||{},facts=r.businessFacts||{};
 const module=(key,label,icon,status,tone='neutral',detail='')=>({key,label,icon,status,tone,detail});
 const info=r.moduleValidation?.information,sku=r.moduleValidation?.sku;
 const state=(v,has)=>v?.length===0?'已完整':v?.length?'待补充':has?'待判断':'未录入';
 const m=a.market,s=a.sample;
 let market='待判断',sample='待判断';
 if(m?.required===false)market='无需调研';else if(m?.required===true)market=m.recommendation&&m.recommendation!=='待调研'?'已完成':m.competitors?.length?'调研中':'待调研';
 if(s?.required===false)sample='无需测样';else if(s?.required===true){const life=sampleLifecycle(s);sample=life.testComplete?'已完成':['不通过','待改进'].includes(s.result)?s.result:s.arrivalDate?(Object.values(s.checks||{}).some(v=>['通过','异常'].includes(v))?'测试中':'待测试'):s.purchaseDate?'待到货':!s.buyer?'待分配':'待采购';}
 const tone=label=>['已完整','已完成','已计算'].includes(label)?'success':['不通过','待改进'].includes(label)?'danger':['未录入','待判断','无需测样','无需调研','待计算'].includes(label)?'neutral':'warning';
 const profit=p.status==='estimated'&&p.results&&Number(d.custom_实际售价)>0?'已计算':p.status?'数据不足':'待计算';
 const money=value=>value==null||value===''||!Number.isFinite(Number(value))?'—':Number(value).toLocaleString('zh-CN',{maximumFractionDigits:2});
 const origin=r.taskSource==='assigned'?'分配选品':r.taskSource==='autonomous'?'自主选品':'';
 const evidence=action=>(facts.milestones||[]).filter(e=>e.action===action).map(e=>(e.person||'系统')+' · '+date(e.at)+' JST').join('；');
 return {identifierLabel:'正式货号',identifier:r.itemCode|| (r.decision?.result==='rejected'?'未生成':'确认中'),origin,
  relations:[{label:'商品发现',channel:facts.discovery?.channel||'未记录',url:facts.discovery?.url,person:facts.discovery?.person,detail:facts.discovery?.at?date(facts.discovery.at):''},
   {label:'找同款',channel:facts.sourcing?.channel||r.source?.platform||'未记录',url:facts.sourcing?.url||d.sourceUrl||r.source?.url,person:facts.sourcing?.person,detail:facts.sourcing?.at?date(facts.sourcing.at):''},
   {label:'资料录入',href:route,person:r.owner||'待认领',detail:evidence('entry-complete'),actions:[...(assign?[assign]:[]),...(claim?[claim]:[])]}],
  modules:[module('entry','商品信息','product',state(info,!!d.item_name),tone(state(info,!!d.item_name)),info?.map(i=>i.message).join('；')||r.moduleValidation?.verificationUnavailable||evidence('entry-complete')),
   module('specifications','SKU','sku',state(sku,!!d.skus?.length),tone(state(sku,!!d.skus?.length)),sku?.map(i=>i.message).join('；')),
   module('profit','利润分析','profit',profit,tone(profit)),module('market','市场调研','search',market,tone(market),evidence('market-completed')),module('sample','样品测试','sample',sample,tone(sample),evidence('sample-completed'))],
  metrics:[{label:'采购价 CNY',value:money(d.custom_单个采购价)},{label:'实际售价 JPY',value:money(d.custom_实际售价)},{label:'预计利润率',value:profit==='已计算'&&p.results.custom_运营后毛利率!=null?money(p.results.custom_运营后毛利率)+'%':'—'}],
  time:'选品时间 '+date(r.createdAt)};
}
