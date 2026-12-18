import test from 'node:test';
import assert from 'node:assert/strict';
import {summarizeWork,businessDate,statisticsRange,nonBusiness} from '../src/services/work-statistics.js';
import {readWorkStatistics} from '../src/services/work-statistics-reader.js';
import {workStatisticsRange,workStatisticsHtml,createWorkStatisticsView} from '../../js/components/work-statistics-view.js';
const at='2026-12-17T15:00:00Z', range={from:'2026-12-18',to:'2026-12-19'};
const e=(id,extra={})=>({id,person_id:'86000',related_object_type:'product_opportunity',related_object_id:'p1',action_code:'entry-complete',result_code:'completed',happened_at:at,payload:{},...extra});
test('JST midnight, exclusive end and invalid dates',()=>{
 assert.equal(businessDate('2026-12-17T14:59:59Z'),'2026-12-17');assert.equal(businessDate(at),'2026-12-18');
 for(const from of ['2026-02-30','2026-13-01','yesterday'])assert.throws(()=>statisticsRange({from}),{statusCode:400});
 assert.throws(()=>statisticsRange({from:'2026-12-19',to:'2026-12-18'}));
 assert.equal(summarizeWork({evidence:[e('before',{happened_at:'2026-12-17T14:59:59Z'}),e('end',{related_object_id:'p2',happened_at:'2026-12-18T15:00:00Z'})]},'86000',range).results.resultCount,0);
});
test('completion date, evidence date, result date use same range, no created-date substitution',()=>{
 const data={works:[{id:'w',owner_person_id:'86000',status:'completed',created_at:'2026-11-01',completed_at:at}],evidence:[e('e')],results:[{id:'r',person_id:'86000',related_object_id:'p2',result_type:'review',status:'validated',observed_at:at}]};
 const s=summarizeWork(data,'86000',range);assert.equal(s.work.completed,1);assert.equal(s.evidence.evidenceCount,1);assert.equal(s.results.resultCount,2);
 assert.equal(summarizeWork(data,'86000',{from:'2026-11-01',to:'2026-11-02'}).work.completed,0);
});
test('explicit test records excluded, legitimate sample testing and arbitrary titles preserved',()=>{
 for(const row of [{metadata:{testOnly:true}},{title:'上线核验（非业务商品）'},{object_context:{title:'【验收测试禁止ERP建档】样例'}}])assert(nonBusiness(row));
 assert(!nonBusiness({title:'样品测试：防水性能测试仪'}));
 const result=summarizeWork({evidence:[e('bad',{payload:{testOnly:true}}),e('good',{related_object_id:'p2',summary:'样品测试',action_code:'sample-tested'})]},'86000',range);assert.equal(result.results.resultCount,1);
});
test('retry on another date is not new outcome; distinct stages and check items survive',()=>{
 const data={evidence:[e('original',{happened_at:'2026-12-16T15:00:00Z'}),e('retry'),e('market',{action_code:'market-completed'}),e('test-a',{action_code:'sample-tested',payload:{result:{check:'weight'}}}),e('test-b',{action_code:'sample-tested',payload:{result:{check:'strength'}}})]};
 const result=summarizeWork(data,'86000',range);assert.equal(result.results.resultCount,3);assert(!result.facts.some(f=>f.id==='retry'));
});
test('result evidence linkage counted once; unknown same-title facts not merged',()=>{
 const data={evidence:[e('e')],results:[{id:'r',person_id:'86000',status:'validated',evidence_id:'e',observed_at:at},{id:'r2',person_id:'86000',status:'validated',result_type:'other-stage',related_object_id:'p1',observed_at:at},{id:'r3',person_id:'86000',status:'validated',result_type:'other-stage',related_object_id:'p1',observed_at:at}]};
 assert.equal(summarizeWork(data,'86000',range).results.resultCount,2);
});
test('failed attempt cannot consume successful stage outcome',()=>{
 const s=summarizeWork({evidence:[e('failed',{result_code:'failed',happened_at:'2026-12-17T14:00:00Z'}),e('success')]},'86000',range);
 assert.equal(s.results.resultCount,1);assert.equal(s.facts[0].id,'success');
});
test('operator, responsible, submitter and system separated; pool completion not double counted',()=>{
 const context={selection_workspace:{pool:{received1688:{evidence:{fileId:'drive-file'}}}}};
 const s=summarizeWork({works:[{id:'w',owner_person_id:'86001'}],evidence:[e('e',{work_item_id:'w',action_code:'pool-collect',object_context:context})],discovery:[{id:'d',object_id:'fx',actor_person_id:'86000',event_type:'discovery.intake-completed',created_at:at,payload:{selectionId:'p1',receipt:{evidence:{fileId:'drive-file'}}}}]},'86000',range);
 assert.equal(s.results.resultCount,1);assert.equal(s.facts[0].operatorPersonId,null);assert.equal(s.facts[0].responsiblePersonId,'86001');assert.equal(s.facts[0].submitterPersonId,'86000');assert.equal(s.facts[0].executorKind,'unknown');
 assert.equal(s.facts[1].executorKind,'system');
 const withoutLaterReceipt=summarizeWork({evidence:[e('e',{action_code:'pool-collect'})]},'86000',range);
 assert.equal(withoutLaterReceipt.facts[0].executorKind,s.facts[0].executorKind);
});
test('native 1688, claim and unclaim are not sourcing outcomes',()=>{
 const discovery=['discovery.claim','discovery.unclaim','discovery.candidate'].map((event_type,i)=>({id:String(i),object_id:'fx',actor_person_id:'86000',event_type,created_at:at,object_context:{sources:[{platform:'1688'}]}}));
 assert.equal(summarizeWork({discovery},'86000',range).results.resultCount,0);
});
test('uncollected time is null, not business elapsed or default zero; collected zero supported',()=>{
 const base={id:'s',person_id:'86000',started_at:at,ended_at:'2026-12-18T14:00:00Z',session_type:'aione',active_seconds:0};
 assert.equal(summarizeWork({sessions:[base]},'86000',range).time.effectiveWorkSeconds,null);
 assert.equal(summarizeWork({sessions:[{...base,metadata:{activeTimeCollected:true}}]},'86000',range).time.effectiveWorkSeconds,0);
 assert.equal(summarizeWork({sessions:[{...base,active_seconds:60},{...base,id:'break',session_type:'break',active_seconds:900}]},'86000',range).time.effectiveWorkSeconds,60);
});
test('reader uses read-only transaction, binds identity, fails closed and releases',async()=>{
 const calls=[];const client={query:async(sql,args)=>{calls.push([sql,args]);return {rows:[]};},release(){calls.push(['release']);}};
 await readWorkStatistics({connect:async()=>client},'86000','86000',range);
 assert.match(calls[0][0],/REPEATABLE READ READ ONLY/);assert.equal(calls.at(-2)[0],'COMMIT');assert.equal(calls.at(-1)[0],'release');
 assert(calls.slice(1,-2).every(([sql,args])=>sql.startsWith('SELECT')&&args[0]==='86000'&&args[1]==='86000'));
 await assert.rejects(()=>readWorkStatistics({},'86000',null,range),{statusCode:401});
});
test('existing UI uses JST, safe escaping, no fictitious time; stale replies do not overwrite',async()=>{
 assert.deepEqual(workStatisticsRange('month',new Date(at)),{from:'2026-12-01',to:'2026-12-19'});
 const summary=summarizeWork({},'86000',range);assert.match(workStatisticsHtml(summary),/未采集/);
 summary.personId='<script>';assert(!workStatisticsHtml(summary).includes('<script>'));
 const host={},pending=[];const render=createWorkStatisticsView(host,()=>new Promise(resolve=>pending.push(resolve)));
 const first=render('86000','month'),second=render('86001','month');pending[1]({...summary,personId:'86001'});await second;pending[0]({...summary,personId:'86000'});await first;assert.match(host.innerHTML,/86001/);assert(!host.innerHTML.includes('86000'));
});
