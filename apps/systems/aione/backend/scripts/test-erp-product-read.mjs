import assert from 'node:assert/strict';
import {once} from 'node:events';
import {erpProductFixture} from './erp-product-read-fixture.mjs';
import {validateSnapshot,authorizeFresh,queryProducts,cacheKey,publicProduct,selectionContribution,responsibility} from '../src/services/erp-product-read-contract.js';
import {createErpProductReadCycle} from './erp-product-read-connector.mjs';
const f=await erpProductFixture(),server=f.app.listen(0,'127.0.0.1');await once(server,'listening');
const base='http://127.0.0.1:'+server.address().port+'/api/v1/selection-workspace';
const req=async(path,{member='86000',method='GET',body,token}={})=>{const r=await fetch(base+path,{method,headers:{'x-test-person':member,'Content-Type':'application/json',...(token?{'x-aione-connector-token':token}:{})},...(body?{body:JSON.stringify(body)}:{})});return {status:r.status,body:await r.json().catch(()=>null),cache:r.headers.get('cache-control')};};
const checks=[];
try{
 const current=validateSnapshot(f.raw);assert.equal(current.products.length,80);assert.equal(current.products[1].stock.quantity,0);assert.equal(current.products[0].stock,null);
 assert.equal(current.products[3].channels.length,3);assert.equal(current.products[3].salePriceJpy,null);assert.equal(current.products[1].salePriceJpy.min,1010);

 if(process.env.ERP_PRODUCT_COST_SNAPSHOT){
  assert.equal(current.products[1].estimatedProfit.status,'estimated');
  assert(Number.isFinite(current.products[1].estimatedProfit.min));
  assert.equal(current.products[3].estimatedProfit.status,'pending');
  assert.equal(current.products[5].estimatedProfit.status,'partial');
  for(const mismatch of ['storeId','salePriceJpy','parameterVersion']){
   const wrongCost=structuredClone(f.raw);for(const e of wrongCost.products[1].channels[0].profitEvidence)e[mismatch]='mismatch';
   assert.equal(validateSnapshot(wrongCost).products[1].estimatedProfit.status,'pending');
  }
  const wrongPurchase=structuredClone(f.raw);wrongPurchase.products[1].skus.forEach(s=>s.purchasePriceCny=99);
  assert.equal(validateSnapshot(wrongPurchase).products[1].estimatedProfit.status,'pending');
  checks.push('existing ERP calculator: complete/partial/pending and store/price/parameter/purchase mismatch');
 }
 const uncertain=structuredClone(f.raw);uncertain.products[1].channels[0].saleState='unknown';assert.equal(validateSnapshot(uncertain).products[1].salePriceJpy,null);
 const dup=structuredClone(f.raw);dup.products[1].channels.push({...dup.products[1].channels[0],id:'duplicate'});assert.throws(()=>validateSnapshot(dup),/冲突/);
 const wrong=structuredClone(f.raw);wrong.products[1].skus[0].parentItemCode='another';assert.throws(()=>validateSnapshot(wrong),/SKU身份/);
 const badUrl=structuredClone(f.raw);badUrl.products[1].channels[0].url='javascript:alert(1)';assert.throws(()=>validateSnapshot(badUrl),/链接/);
 const stale={snapshot:current,heartbeat_at:new Date(),connection_state:'online'};assert.throws(()=>authorizeFresh(stale,Date.now()+181000),/不可核验/);
 const search=queryProducts(current.products,'86001',{q:'TEST-P002-1'});assert.equal(search.total,1);assert.equal(queryProducts(current.products,'86001',{q:'TEST-P001'}).total,0);
 const all=(await req('/catalogue/products')).body;assert.equal(all.total,80);assert.equal(all.items.length,24);assert(!JSON.stringify(all).includes('allowedMembers'));assert.equal((await req('/catalogue/products')).cache,'private, no-store');
 assert.equal((await req('/catalogue/products?category='+encodeURIComponent('合成家居'))).body.total,40);
 const employee=await req('/catalogue/products',{member:'86001'});assert.equal(employee.status,200);assert.equal(employee.body.total,40);assert(employee.body.items.every(p=>p.ownerMemberId==='86001'));
 assert.equal((await req('/catalogue/products/TEST-P001',{member:'86001'})).status,404);
 assert.equal((await req('/catalogue/products/TEST-P002',{member:'86006'})).status,403);
 assert.equal((await req('/catalogue/products',{method:'POST',body:{}})).status,405);
 assert.equal((await req('/catalogue/products?page=-1')).status,400);
 assert.equal((await req('/catalogue/products?sort=not-allowed')).status,400);
 const pages=[];for(let page=0;page<4;page++)pages.push(...(await req('/catalogue/products?page='+page)).body.items.map(p=>p.itemCode));assert.equal(new Set(pages).size,80);
 checks.push('80-product stable paging/search/filter','two identities and disabled employee','SKU identity and same-store dedup','zero/unknown and sale evidence','readonly methods');
 const linked=(await req('/catalogue/products/TEST-P002',{member:'86001'})).body.product;
 assert.equal(linked.ownerMemberId,'86001');assert.equal(linked.selectionContributor.memberId,'86000');assert.equal(linked.selectionNumber,'test261222272');
 assert.equal((await req('/catalogue/products?q=86000',{member:'86001'})).body.total,1);
 assert.equal((await req('/catalogue/products?q=86001',{member:'86001'})).body.total,0);
 const many=(await req('/catalogue/products/TEST-P008',{member:'86001'})).body.product;
 assert.equal(many.channels.length,25);assert.equal(many.channels[0].operationsResponsibility.memberId,'86000');assert.equal(many.channels[0].listingResponsibility.memberId,'86001');
 assert.equal(many.channels[1].operationsResponsibility.source,'product-store-assignment');assert.equal(many.channels[3].operationsResponsibility.state,'restricted');assert(!('memberId' in many.channels[3].operationsResponsibility));assert(!JSON.stringify(many).includes('visibleTo'));
 assert.equal((await req('/catalogue/products/TEST-P008')).body.product.channels[3].operationsResponsibility.memberId,'86000');
 assert.equal(selectionContribution({...current.products[1],selectionId:null},null).selectionContributor.state,'unknown');
 assert.equal(selectionContribution(current.products[1],{itemCode:'wrong',contributor:{memberId:'86001'}}).selectionContributor.state,'restricted');
 assert.throws(()=>responsibility({state:'verified',memberId:'86001',source:'ERP-owner',reference:'x'},['store-master']),/来源/);
 assert.equal(publicProduct(current.products[1],'86001').responsibilities.images.memberId,'86001');
 const fallback=structuredClone(current.products[1]);fallback.channels[0].operationsOverride={state:'unknown'};assert.equal(publicProduct(fallback,'86001').channels[0].operationsResponsibility.source,'store-master');
 checks.push('authorized confirmed selection contributor, not owner/importer; search before paging','25 stores, default/specific/unknown/restricted operations and independent listing task responsibility');
 const path='/catalogue/products/TEST-P002/interactions';
 assert.equal((await req(path)).status,200);
 for(const member of ['86000','86001'])for(const kind of ['like','follow','favorite']){
  for(let n=0;n<2;n++)assert.equal((await req(path+'/reactions/'+kind,{member,method:'PUT',body:{active:true}})).status,200);
 }
 let reactions=(await req(path)).body.reactions;assert.equal(reactions.length,6);assert.equal(reactions.filter(r=>r.person_id==='86001').length,3);
 assert.equal((await req('/catalogue/products/TEST-P002',{member:'86001'})).body.product.interactions.length,6);
 assert.equal((await req(path+'/reactions/like',{member:'86000',method:'PUT',body:{active:false}})).status,200);
 assert.equal((await req(path)).body.reactions.length,5);
 const msg={kind:'comment',body:'隔离评论',requestId:crypto.randomUUID()};
 assert.equal((await req(path+'/messages',{method:'POST',body:msg})).status,201);
 assert.equal((await req(path+'/messages',{method:'POST',body:msg})).status,201);
 const share={kind:'share',body:'隔离分享',recipients:['86001'],requestId:crypto.randomUUID()};
 assert.equal((await req(path+'/messages',{method:'POST',body:share})).status,201);
 assert.equal((await req(path,{member:'86001'})).body.messages.length,2);
 assert.equal((await req(path+'/messages',{method:'POST',body:{...share,requestId:crypto.randomUUID(),recipients:['86006']}})).status,403);
 assert.equal((await req('/catalogue/products/TEST-P001/interactions',{member:'86001'})).status,404);
 f.directory.employees.find(e=>e.memberId==='86001').loginEnabled=false;
 assert.equal((await req(path+'/reactions/like',{member:'86001',method:'PUT',body:{active:true}})).status,403);
 f.directory.employees.find(e=>e.memberId==='86001').loginEnabled=true;
 assert.equal((await req(path)).body.reactions.length,5);
 checks.push('shared ERP-item reactions persistent/idempotent/two identities/cancel','shared comments/share recipient access and revocation');
 const p=current.products[1],a=p.assets[0],image='/catalogue/products/'+p.itemCode+'/images/'+a.id;
 assert.notEqual(cacheKey(p.itemCode,a,'thumbnail','86000'),cacheKey(p.itemCode,a,'thumbnail','86001'));
 assert.equal((await req(image,{member:'86001'})).status,202);await f.images();assert.equal((await req(image,{member:'86001'})).status,200);assert.equal((await req(image+'?part=0',{member:'86001'})).status,200);
 assert.equal((await req(image+'?variant=../secret')).status,400);
 assert.equal((await req(image+'?part=-1')).status,404);
 f.directory.employees.find(e=>e.memberId==='86001').loginEnabled=false;
 assert.equal((await req(image,{member:'86001'})).status,403);assert.equal((await req('/catalogue/products',{member:'86001'})).status,403);
 f.directory.employees.find(e=>e.memberId==='86001').loginEnabled=true;
 f.directory.receivedAt=new Date(Date.now()-181000).toISOString();assert.equal((await req('/catalogue/products')).status,503);assert.equal((await req(image)).status,503);await f.refresh();
 await f.pool.query("UPDATE erp_product_read_state SET connection_state='erp_unavailable'");assert.equal((await req('/catalogue/products')).status,503);assert.equal((await req(image)).status,503);await f.refresh();
 const transportPath=image+'?variant=preview';assert.equal((await req(transportPath)).status,202);
 const bridge=createErpProductReadCycle({erp:async(_script,input)=>input.action==='snapshot'?{ok:true,result:{...f.raw,capturedAt:new Date(Date.now()+10).toISOString()}}:{ok:true,result:{base64:f.png.toString('base64'),contentType:'image/png'}},api:async(path,body)=>{const r=await req(path,{method:'POST',body,token:'isolated-product-token'});if(r.status!==200)throw Error('isolated bridge '+r.status);return r.body;}});
 assert.equal(await bridge(),1);const imageMeta=await req(transportPath);assert.equal(imageMeta.status,200);assert.equal(imageMeta.body.contentType,'image/webp');assert(imageMeta.body.size<f.png.length);checks.push('HTTP queue/claim/lease/derivative/chunk/hash bridge');
 assert.equal((await req('/connector/catalogue/snapshot',{method:'POST',body:f.raw})).status,401);
 assert.equal((await req('/connector/catalogue/snapshot',{method:'POST',body:f.raw,token:'isolated-product-token'})).status,409);
 const next={...f.raw,capturedAt:new Date(Date.now()+1000).toISOString()};assert.equal((await req('/connector/catalogue/snapshot',{method:'POST',body:next,token:'isolated-product-token'})).status,200);
 checks.push('permission freshness on list/detail/image/cache','offline fail closed','connector token and out-of-order snapshots');
 let calls=[];const cycle=createErpProductReadCycle({erp:async()=>{throw Error('offline');},api:async(path,body)=>{calls.push([path,body]);return {jobs:[]};}});assert.equal(await cycle(),0);assert.equal(calls.at(-1)[1].state,'erp_unavailable');checks.push('independent lane failure isolation');
 console.log(JSON.stringify({passed:checks,productionWrites:0},null,2));
}finally{server.closeAllConnections();await new Promise(r=>server.close(r));await f.close();}
