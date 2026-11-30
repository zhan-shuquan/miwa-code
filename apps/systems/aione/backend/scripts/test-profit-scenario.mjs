import assert from 'node:assert/strict';
import {trialValue,costValue,composition,judgement,createTrialScenario} from '../../js/services/selection-profit-scenario.js';
for(const v of ['',null,undefined,' '])assert.equal(trialValue(v).state,'empty');
for(const v of ['0',-1,'NaN','Infinity','1e999','3x','1,000'])assert.equal(trialValue(v).state,'invalid');
for(const v of ['1','0.01','1.2345'])assert.equal(trialValue(v).value,Number(v));
const priced=(profit=40,rate=40)=>({status:'estimated',results:{custom_到日本仓成本:20,custom_日本配送日本:20,custom_平台交易成本:10,custom_销售运营成本:10,custom_运营后毛利润:profit,custom_运营后毛利率:rate},calculationContext:{targetMargin:40}});
assert.equal(costValue(priced(),'totalCost'),60);assert.equal(composition(priced(),100).total,100);
assert.equal(judgement(priced(),100),'达到目标利润率');assert.equal(judgement(priced(10,10),100),'低于目标利润率');
assert.equal(judgement(priced(0,0),60),'保本状态');assert.equal(judgement(priced(-10,-20),50),'亏损风险');
assert.deepEqual(composition(priced(-10,-20),50).values,[20,20,20,0]);assert.equal(composition(priced(-10,-20),50).loss,10);
assert.equal(composition(priced(),101),null);assert.equal(costValue({status:'incomplete'},'totalCost'),null);
const zero=priced();zero.results.custom_到日本仓成本=0;assert.equal(costValue(zero,'到日本仓成本'),0);
zero.results.custom_到日本仓成本=null;assert.equal(costValue(zero,'totalCost'),null);
const business={custom_实际售价:100,skus:[{supplierSkuId:'preserved'}]};
let pending=[],changes=0;
const scenario=createTrialScenario(data=>new Promise((resolve,reject)=>pending.push({data,resolve,reject})),()=>changes++);
scenario.set('200');const first=scenario.refresh(business);scenario.set('300');const second=scenario.refresh(business);
assert.equal(business.custom_实际售价,100);assert.equal(pending[0].data.custom_实际售价,200);
pending[1].resolve(priced(240,80));await second;pending[0].resolve(priced(140,70));await first;
assert.equal(scenario.state.result.results.custom_运营后毛利润,240);
scenario.set('400');const failure=scenario.refresh(business);pending[2].reject(Error('isolated error'));await failure;assert.equal(scenario.state.error,'isolated error');
scenario.set('500');const stale=scenario.refresh(business);scenario.set('');pending[3].resolve(priced());await stale;assert.equal(scenario.state.result,null);
assert(!JSON.stringify(business).includes('trial'));assert(changes>0);
scenario.set('100');const changedParameters=scenario.refresh({...business,salesPlatform:'isolated-other',custom_aione_ads:3});
assert.equal(pending[4].data.salesPlatform,'isolated-other');assert.equal(pending[4].data.custom_aione_ads,3);pending[4].resolve(priced());await changedParameters;
scenario.dispose();assert.equal(createTrialScenario(()=>{},()=>{}).state.raw,'');
console.log('PASS scenario validation, zero/missing, chart reconciliation/loss, judgement, payload isolation, stale response, reset and failure');

if(process.env.AIONE_PROFIT_API_TEST==='1'){
 const origin='http://127.0.0.1:8765';
 const login=await fetch(origin+'/__preview/login',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({account:'employeeA'})});assert.equal(login.status,200);
 const cookie=login.headers.get('set-cookie').split(';')[0];
 const api=async(path,body,method=body?'POST':'GET')=>{const r=await fetch(origin+'/api/v1/selection-workspace'+path,{method,headers:{cookie,'content-type':'application/json'},...(body?{body:JSON.stringify(body)}:{})});const v=await r.json();assert(r.ok,JSON.stringify(v));return v;};
 const base={item_name:'利润共享隔离验收',shortNameManual:true,custom_单个采购价:5,custom_单个净重g:100,custom_套装数量:1,custom_国际物流方式:'空运大件（普货）',custom_中国包装方式:'原装',custom_日本包装物:'A4信封',custom_日本发货尺寸:'3cm厚',custom_实际售价:5980,salesPlatform:'Rakuten',custom_aione_coupon:0,custom_aione_points:0,custom_aione_ads:0,custom_aione_other:0};
 const cases=[{}, {custom_aione_coupon:50},{custom_aione_coupon_mode:'固定金额',custom_aione_coupon_amount:2990},{custom_aione_coupon:20,custom_aione_points:1,custom_aione_ads:2,custom_aione_other:3},{custom_实际售价:100},{custom_实际售价:''},{custom_套装数量:3},{custom_实际售价:5980.125}];
 const report=[];
 for(const change of cases){const data={...base,...change},formal=await api('/calculate',data);const s=createTrialScenario(values=>api('/calculate',values),()=>{});s.set(String(data.custom_实际售价));await s.refresh(data);
  if(s.state.state==='valid'){
    const normalized=p=>({...p,results:{...p.results,custom_aione_calculated_at:undefined}});
    assert.deepEqual(normalized(s.state.result),normalized(formal));
    assert(composition(formal,Number(data.custom_实际售价)),JSON.stringify(formal));
  }
  report.push({input:change,status:formal.status,total:costValue(formal,'totalCost'),profit:costValue(formal,'运营后毛利润'),rule:formal.ruleVersion});
 }
 let record=await api('/records',{data:{...base,custom_商品长标题中文:'隔离验收｜利润分析与共享Aside',custom_miwa_auxiliary_info:'材质：ABS',custom_主要材质1:'棉',materialManual:true,operatingStrategy:'隔离验收：保留运营策略'},requestKey:crypto.randomUUID()});
 const path='/records/'+encodeURIComponent(record.id);const s=createTrialScenario(values=>api('/calculate',values),()=>{});s.set('6980');await s.refresh(record.data);
 assert.equal((await api(path)).data.custom_实际售价,5980);
 record=await api(path,{data:{...record.data,custom_实际售价:s.state.value},version:record.version},'PATCH');s.set('');
 assert.equal((await api(path)).data.custom_实际售价,6980);assert.equal(record.data.trialPrice,undefined);
 console.log(JSON.stringify({passed:true,cases:report,previewRecord:record.id},null,2));
}

if(process.env.AIONE_PROFIT_SNAPSHOT){
 const {readFile}=await import('node:fs/promises');
 const original=JSON.parse(await readFile(process.env.AIONE_PROFIT_SNAPSHOT,'utf8'));
 original.version='isolated-parameter-fixture';
 const values={custom_单个采购价:5,custom_单个净重g:100,custom_套装数量:1,custom_国际物流方式:'空运大件（普货）',custom_中国包装方式:'原装',custom_日本包装物:'A4信封',custom_日本发货尺寸:'3cm厚',custom_实际售价:5980,custom_aione_coupon:0,custom_aione_points:0,custom_aione_ads:0,custom_aione_other:0};
 const run=async(snapshot,data=values)=>{const r=await fetch('http://127.0.0.1:8758/calculate',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({snapshot,values:data})});const v=await r.json();assert(r.ok,JSON.stringify(v));return v;};
 const before=await run(original), modified=structuredClone(original);modified.settings.platform_rate=12;modified.settings.tariff_rate=20;
 const after=await run(modified);assert.notEqual(before.results.custom_平台交易成本,after.results.custom_平台交易成本);assert.notEqual(before.results.custom_到日本仓成本,after.results.custom_到日本仓成本);
 assert.equal(before.ruleVersion,after.ruleVersion);assert.deepEqual((await run(original)).results.custom_平台交易成本,before.results.custom_平台交易成本);
 const missing=await run(original,{...values,custom_单个净重g:0});assert.equal(missing.status,'incomplete');assert.equal(costValue(missing,'totalCost'),null);
 const impossible=await run(original,{...values,custom_aione_coupon:95,custom_aione_ads:95});assert.equal(impossible.results.custom_目标毛利率达标售价,0);assert.equal(costValue(impossible,'目标毛利率达标售价'),null);
 console.log('PASS in-memory ERP parameter change uses same rule; missing costs and unattainable target. No ERP settings written.');
}
