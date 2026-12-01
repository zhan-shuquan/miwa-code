import {assessmentValue} from '../../../js/services/selection-assessment.js';
import {costValue} from '../../../js/services/selection-profit-scenario.js';
export function sampleLogisticsConfig(snapshot){return {
 methods:(snapshot.settings?.logistics||[]).filter(x=>x.enabled).map(({method,billing,fulfillment,first_weight,additional_weight})=>({method,billing,fulfillment,firstWeightG:first_weight,incrementG:additional_weight,volumeRule:null})),
 packaging:(snapshot.settings?.fees||[]).filter(x=>x.enabled&&x.category==='中国包装').map(x=>x.fee_key),
 volumeRuleStatus:'ERP现有契约未提供体积重量系数；体积重量待核实',
};}
export async function sampleLogisticsComparison(record,snapshot,calculate){
 const s=assessmentValue(record).sample,config=sampleLogisticsConfig(snapshot),fx=Number(snapshot.exchange?.[0]?.exchange_rate);
 const exchangeRate=Number.isFinite(fx)&&fx>0?fx:null;
 const rows=[];
 for(const method of config.methods.filter(m=>s.methods.includes(m.method))){
  const manual=s.transportQuotes.find(q=>q.method===method.method&&q.quantity===1&&q.billedKg>0&&q.source&&q.date);
  const weight=manual?manual.billedKg*1000:s.package.weight;
  const row={method:method.method,billing:method.billing,volumeKg:null,billedKg:weight>0?weight/1000:null,weightSource:manual?'物流商人工计费重量':'实测包装重量',freightJPY:null,status:'待核算',note:config.volumeRuleStatus,quotes:[]};
  if(weight>0){
   // Call the established ERP function on a detached single-unit scenario.
   // Never infer batch volume or rewrite the saved product/cost parameters.
   const scenario={...record.data,custom_套装数量:1,custom_单个净重g:weight,custom_单个采购价:s.unitPrice??record.data.custom_单个采购价,custom_国际物流方式:method.method,custom_库存类型:method.fulfillment};
   const pricing=await calculate(scenario,snapshot);
   row.freightJPY=costValue(pricing,'国际物流成本');row.ruleVersion=pricing.ruleVersion;row.parameterVersion=pricing.parameterVersion;
   row.status=row.freightJPY==null?'待核算':'ERP单件重量口径试算';
   if(row.freightJPY==null)row.note=pricing.message||'ERP计算资料不完整';
   row.quotes=s.quotes.filter(q=>q.price!=null&&q.quantity>0).map(q=>({quantity:q.quantity,unitCNY:q.price,unitPurchaseAndFreightJPY:exchangeRate&&row.freightJPY!=null?q.price*exchangeRate+row.freightJPY:null,batchTotalJPY:null,note:'仅单件采购价与单件运费参考，整批运费待报价'}));
  }
  rows.push(row);
 }
 const manual=s.transportQuotes.map(q=>{
  const eligible=s.quotes.filter(t=>t.price!=null&&t.quantity>0&&t.quantity<=q.quantity).sort((a,b)=>b.quantity-a.quantity);
  const tier=eligible[0],unambiguous=tier&&new Set(eligible.filter(t=>t.quantity===tier.quantity).map(t=>t.price)).size===1;
  const unitPurchase=unambiguous?(q.currency==='CNY'?tier.price:exchangeRate?tier.price*exchangeRate:null):null;
  return {...q,sourceType:'人工报价',unitFreight:q.amount==null?null:q.amount/q.quantity,unitPurchase,quotedMOQ:unambiguous?tier.quantity:null,batchPurchaseAndFreight:q.amount!=null&&unitPurchase!=null?unitPurchase*q.quantity+q.amount:null};
 });
 return {comparison:{rows,manual,exchangeRate,exchangeDate:snapshot.exchange?.[0]?.date||null,parameterVersion:snapshot.version||snapshot.capturedAt,volumeRuleStatus:config.volumeRuleStatus,scope:'采购及国际运费参考，不含关税、日本配送、平台及运营费用；单件试算不代表整批物流报价。'}};
}
