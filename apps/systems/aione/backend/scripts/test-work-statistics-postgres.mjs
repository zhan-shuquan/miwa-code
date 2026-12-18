import assert from 'node:assert/strict';
import {workStatisticsFixture} from './work-statistics-fixture.mjs';
import {readWorkStatistics} from '../src/services/work-statistics-reader.js';
const f=await workStatisticsFixture();
try {
 const before=(await f.pool.query('SELECT row_to_json(w) row FROM public.work_items w ORDER BY id')).rows;
 const data=await readWorkStatistics(f.pool,'86000','86000');
 assert.equal(data.work.total,1);assert.equal(data.results.resultCount,2);assert.equal(data.time.effectiveWorkSeconds,null);
 assert.equal((await readWorkStatistics(f.pool,'86001','86000')).results.resultCount,1);
 await f.pool.query(`UPDATE public.work_items SET metadata='{"visibility":"private"}' WHERE id='w2'`);
 assert.equal((await readWorkStatistics(f.pool,'86001','86009')).results.resultCount,0);
 assert.equal((await readWorkStatistics(f.pool,'86001','86001')).results.resultCount,1);
 // A person selector is not an authorization grant. Verify both directions,
 // including mixed-case flags accepted by the existing object access function.
 await f.pool.query(`UPDATE public.work_items SET metadata='{"visibility":"PRIVATE"}',created_by_person_id=owner_person_id WHERE id IN ('w1','w2')`);
 assert.equal((await readWorkStatistics(f.pool,'86001','86000')).results.resultCount,0);
 assert.equal((await readWorkStatistics(f.pool,'86000','86001')).results.resultCount,0);
 assert.equal((await readWorkStatistics(f.pool,'86000','86000')).results.resultCount,2);
 assert.equal((await readWorkStatistics(f.pool,'86001','86001')).results.resultCount,1);
 await f.pool.query(`UPDATE public.work_items SET metadata='{"sensitive":"TRUE"}' WHERE id='w2'`);
 assert.equal((await readWorkStatistics(f.pool,'86001','86000')).results.resultCount,0);
 await f.pool.query(`UPDATE public.work_items SET metadata='{}',created_by_person_id='86000' WHERE id IN ('w1','w2')`);
 await f.pool.query(`UPDATE public.work_items SET metadata='{}' WHERE id='w2'`);
 assert.deepEqual((await f.pool.query('SELECT row_to_json(w) row FROM public.work_items w ORDER BY id')).rows,before);
 assert.equal((await readWorkStatistics(f.pool,'86000','86000',{from:'2000-01-01',to:'2000-01-02'})).results.resultCount,0);
 await f.pool.query(`INSERT INTO public.work_sessions(id,person_id,work_item_id,session_type,started_at,active_seconds) VALUES('session-review','86000','w2','aione',NOW(),120)`);
 assert.equal((await readWorkStatistics(f.pool,'86000','86000')).time.effectiveWorkSeconds,120);
 await f.pool.query(`UPDATE public.product_opportunities SET title='非业务验收商品' WHERE id='p1'`);
 assert.equal((await readWorkStatistics(f.pool,'86000','86000')).time.effectiveWorkSeconds,null);
 assert.equal((await readWorkStatistics(f.pool,'86001','86001')).results.resultCount,0);
 console.log('PASS actual PostgreSQL: shared reader SQL, snapshot, date filters, stage dedupe, test exclusion, owner/actor split, private visibility, no source-record changes');
} finally {await f.close();}
