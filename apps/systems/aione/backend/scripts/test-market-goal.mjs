import assert from 'node:assert/strict';
import {assessmentValue,ASSESSMENT_RULES} from '../../js/services/selection-assessment.js';
import {marketRequired,marketDefaults} from '../../js/services/market-research.js';
import {validateAssessment} from '../src/services/selection-assessment.js';
const fresh=assessmentValue({});
assert.equal(fresh.market.required,false);
const blank=marketDefaults({});delete blank.required;assert.equal(marketRequired(blank),false);
for(const market of [{keyword:'关键词'},{cycle:{peak:[12]}},{painPoints:[{id:'p',problem:'问题'}]},{risks:{市场竞争风险:'低风险'}},{recommendation:'推荐选品'},{assetNotes:{a:{title:'参考'}}}])assert.equal(assessmentValue({assessments:{market}}).market.required,true);
for(const record of [{data:{selectionRationale:'历史选品依据'}},{researchAssetIds:['asset']},{marketAssets:[{id:'asset'}]},{data:{referenceLinks:['https://example.invalid/old']}}])assert.equal(assessmentValue(record).market.required,true);
for(const required of [true,false])assert.equal(assessmentValue({researchAssetIds:['asset'],assessments:{market:{required,keyword:'已有资料'}}}).market.required,required);
const validate=(v,prev=fresh)=>validateAssessment(v,prev,[],ASSESSMENT_RULES,[]);
assert.equal(validate(fresh).market.required,false);
assert.equal(validate({...fresh,market:{required:false}}).market.required,false);
assert.throws(()=>validate({...fresh,market:{...fresh.market,required:'false'}}),/布尔/);
const populated=structuredClone(fresh);populated.market.required=true;populated.market.keyword='完整保留';populated.market.competitors=[{id:'one',name:'竞品',url:'https://example.invalid/item',price:123}];
const stored=validate(populated),off=validate({...stored,market:{...stored.market,required:false}},stored);
assert.deepEqual({...off.market,required:true},stored.market);assert.deepEqual(off.sample,stored.sample);
const oldClient=structuredClone(off);delete oldClient.market.required;assert.equal(validate(oldClient,off).market.required,false);
assert.throws(()=>validate({...off,market:{...off.market,competitors:[{id:'bad',url:'javascript:alert(1)'}]}},off),/HTTP/);
console.log('PASS market goal: defaults, historical evidence, explicit precedence, old-client compatibility, empty optional data, data retention, URL safety');

if(process.env.AIONE_MARKET_GOAL_API_TEST!=='1')process.exit(0);
const base=process.env.AIONE_MARKET_GOAL_PREVIEW_URL||'http://127.0.0.1:8772';
assert.match(base,/^http:\/\/127\.0\.0\.1:\d+$/);
const login=await fetch(base+'/__preview/login',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({account:'employeeA'})});assert(login.ok);const cookie=login.headers.get('set-cookie').split(';')[0];
const api=async(path,method='GET',body,status=200)=>{const response=await fetch(base+'/api/v1/selection-workspace'+path,{method,headers:{cookie,'content-type':'application/json'},...(body?{body:JSON.stringify(body)}:{})});assert.equal(response.status,status,await response.clone().text());return response.json();};
let r=await api('/records','POST',{requestKey:crypto.randomUUID(),data:{item_name:'【隔离测试】市场调研目标与折叠',sourceUrl:'https://example.invalid/market-goal/'+crypto.randomUUID(),custom_单个采购价:5,custom_单个净重g:100,referenceLinks:['https://example.invalid/new-reference']}},201);
assert.equal(r.assessments.market.required,false);
const path='/records/'+encodeURIComponent(r.id),originalData=structuredClone(r.data),originalJobs=structuredClone(r.jobs||[]);let v=assessmentValue(r);
const save=async()=>{r=await api(path+'/assessments','PUT',{version:r.version,value:v});v=assessmentValue(r);};
await save();assert.equal(r.assessments.market.required,false);let reread=await api(path);assert.equal(reread.assessments.market.required,false);
const before=structuredClone(v.sample);v.market.required=true;v.market.keyword='保留的调研关键词';v.market.targetCustomer='隔离测试客户';v.market.competitors=[{id:'fixture-competitor',name:'演示竞品',url:'https://example.invalid/competitor',price:1500}];await save();const research=structuredClone(v.market);assert.deepEqual(v.sample,before);
v.market.required=false;await save();reread=await api(path);assert.deepEqual({...reread.assessments.market,required:true},research);assert.deepEqual(reread.data,originalData);assert.deepEqual(reread.jobs,originalJobs);assert.deepEqual(reread.assessments.sample,before);
v.market.required=true;await save();assert.deepEqual(v.market,research);const version=r.version;await save();assert.equal(r.version,version);
await api(path+'/assessments','PUT',{version:version-1,value:v},409);
// Database-backed legacy fixtures: only this newly-created isolated record is modified.
const pg=(await import('pg')).default,db=new pg.Client({connectionString:'postgres://aione_test:isolated-local-test-only@127.0.0.1:15432/aione_selection'});await db.connect();
try{
 await db.query("UPDATE product_opportunities SET selection_workspace=selection_workspace #- '{assessments,market,required}' WHERE id=$1",[r.id]);
 r=await api(path);v=assessmentValue(r);assert.equal(v.market.required,true);await save();assert.equal(r.assessments.market.required,true);
 v.market.required=false;await save();assert.equal(assessmentValue(await api(path)).market.required,false);
 const row=(await db.query("SELECT selection_workspace->'assessments'->'market'->'required' AS required FROM product_opportunities WHERE id=$1",[r.id])).rows[0];assert.equal(row.required,false);
}finally{await db.end();}
console.log(JSON.stringify({passed:true,id:r.id,url:base+'/#/product-home?view=entry&id='+encodeURIComponent(r.id),checks:['database persisted goal','save/reopen','toggle retains research','sample and product unchanged','ERP jobs unchanged','optimistic concurrency','idempotency','legacy inference saved explicitly']},null,2));

