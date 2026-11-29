import assert from 'node:assert/strict';
import {materialSuggestion,materialIsManual} from '../../js/services/selection-material.js';
const options=['棉','ABS','不锈钢','不确定'];
assert.equal(materialSuggestion('材质：ABS',options),'ABS');
assert.equal(materialSuggestion('主要材质：棉\n材料：ABS',options),'棉');
for(const s of ['','材质：ABS+不锈钢','材质：未知','材质：棉\n材质：ABS','标题：棉袜']) assert.equal(materialSuggestion(s,options),'');
assert.equal(materialIsManual({custom_主要材质1:'历史原文'}),true);
assert.equal(materialIsManual({custom_主要材质1:'',materialManual:true}),true);
assert.equal(materialIsManual({custom_主要材质1:'棉',materialManual:false}),false);
if(process.env.AIONE_PRODUCT_INFO_API_TEST==='1') {
 const origin='http://127.0.0.1:8765';
 const login=await fetch(origin+'/__preview/login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({account:'employeeA'})});assert.equal(login.status,200);
 const cookie=login.headers.get('set-cookie').split(';')[0];
 const call=async(path,body,method=body?'POST':'GET')=>{const r=await fetch(origin+'/api/v1/selection-workspace'+path,{method,headers:{cookie,'Content-Type':'application/json'},...(body?{body:JSON.stringify(body)}:{})});const v=await r.json();assert(r.ok,JSON.stringify(v));return v;};
 const boot=await call('/bootstrap');assert(boot.fields.some(f=>f.id==='custom_主要材质1'&&!f.required&&f.type==='text'));
 const base={item_name:'局部布局隔离验收',shortNameManual:true,custom_商品长标题中文:'隔离验收资料',custom_单个采购价:5,custom_单个净重g:100,custom_套装数量:1,custom_实际售价:'',custom_miwa_auxiliary_info:'材质：ABS',materialManual:false};
 let r=await call('/records',{data:base,requestKey:crypto.randomUUID()});const path='/records/'+encodeURIComponent(r.id);
 assert.equal(r.data.custom_主要材质1,'ABS');assert(r.data.custom_实际售价==null||r.data.custom_实际售价==='');
 assert((await call('/confirmation-check',r.data)).issues.some(i=>i.field==='custom_实际售价'));
 for (const value of ['不锈钢','混合自填原文','']) {
  r=await call(path,{data:{...r.data,custom_主要材质1:value,materialManual:true,custom_miwa_auxiliary_info:'材质：棉'},version:r.version},'PATCH');
  const loaded=await call(path);assert.equal(loaded.data.custom_主要材质1,value);assert.equal(loaded.data.materialManual,true);
 }
 r=await call(path,{data:{...r.data,custom_实际售价:5980,custom_aione_coupon_mode:'百分比',custom_aione_coupon:50,custom_aione_points:1,custom_aione_ads:2,custom_aione_other:3,operatingStrategy:'保留迁移策略',custom_miwa_selection_notes:'采购备注'},version:r.version},'PATCH');
 const loaded=await call(path);for(const k of ['custom_实际售价','custom_aione_coupon_mode','custom_aione_coupon','custom_aione_points','custom_aione_ads','custom_aione_other','operatingStrategy','custom_miwa_selection_notes'])assert.deepEqual(loaded.data[k],r.data[k]);
 assert.equal((await call('/confirmation-check',loaded.data)).issues.some(i=>i.field==='custom_实际售价'),false);
 const priced=await call('/calculate',loaded.data);assert.equal(priced.status,'estimated',JSON.stringify(priced));assert.equal(priced.results.custom_平台交易成本,299);
 const fixed=await call('/calculate',{...loaded.data,custom_aione_coupon_mode:'固定金额',custom_aione_coupon_amount:1000});assert.equal(fixed.results.custom_平台交易成本,498);
 const none=await call('/calculate',{...loaded.data,custom_aione_coupon:0});assert.equal(none.results.custom_平台交易成本,598);
 const changed=await call('/calculate',{...loaded.data,custom_实际售价:6980});assert.equal(changed.status,'estimated');assert.notDeepEqual(changed.results,priced.results);
 console.log('API PASS draft empty price, required confirmation, material auto/manual/empty/unknown persistence, operating save/reopen, price calculation');
}
console.log('PASS product information V1 material contract');
