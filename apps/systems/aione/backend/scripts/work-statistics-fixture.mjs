import pg from 'pg';
import {readFile} from 'node:fs/promises';
import {randomUUID} from 'node:crypto';
// Existing local isolated PostgreSQL only. Never inherit production connection settings.
export async function workStatisticsFixture() {
  if(process.env.NODE_ENV==='production')throw Error('Test fixture forbidden in production');
  const schema='test_work_stats_'+randomUUID().replaceAll('-','');
  const pool=new pg.Pool({connectionString:'postgres://aione_test:isolated-local-test-only@127.0.0.1:15432/aione_selection_candidate',max:3});
  const identity=(await pool.query('SELECT current_database() db,current_user usr')).rows[0];
  if(identity.db!=='aione_selection_candidate'||identity.usr!=='aione_test')throw Error('Wrong isolated target');
  await pool.query(`CREATE SCHEMA ${schema}`);
  const rewrite=sql=>sql.replaceAll('public.',schema+'.');
  const connect=pool.connect.bind(pool);
  const scoped={connect:async()=>{const c=await connect();const q=c.query.bind(c);return {query:(sql,...args)=>q(rewrite(sql),...args),release:()=>c.release()};},query:async(sql,...args)=>{const c=await scoped.connect();try{return await c.query(sql,...args);}finally{c.release();}}};
  await scoped.query('CREATE TABLE public.businesses(id text PRIMARY KEY);CREATE TABLE public.assignments(id text PRIMARY KEY)');
  await scoped.query(await readFile(new URL('../../../../../data-code/migrations/0020_work_time_money_result.sql',import.meta.url),'utf8'));
  await scoped.query(`ALTER TABLE public.work_items ADD COLUMN responsible_person_id text,ADD COLUMN assigned_by_person_id text,ADD COLUMN verifier_person_id text;
   CREATE TABLE public.product_opportunities(id text PRIMARY KEY,title text,selection_workspace jsonb);
   CREATE TABLE public.discovery_records(id text PRIMARY KEY,body text);
   CREATE TABLE public.discovery_events(id text PRIMARY KEY,object_id text,actor_person_id text,event_type text,created_at text,payload text);
   CREATE TABLE public.object_reactions(id text,object_type text,object_id text,person_id text,reaction_type text,removed_at timestamptz);`);
  const now=new Date().toISOString();
  await scoped.query(`INSERT INTO public.work_items(id,title,work_type,status,owner_person_id,created_by_person_id,started_at,completed_at,related_object_type,related_object_id)
    VALUES('w1','合成示例：选品评估','selection_research','completed','86000','86000',$1,$1,'product_opportunity','p1'),
    ('w2','合成示例：样品采购','procurement','completed','86001','86000',$1,$1,'product_opportunity','p1'),
    ('excluded','非业务验收示例','selection_research','completed','86000','86000',$1,$1,null,null)`,[now]);
  await scoped.query(`INSERT INTO public.product_opportunities VALUES('p1','合成示例商品','{}');
    INSERT INTO public.work_evidence(id,work_item_id,person_id,related_object_type,related_object_id,evidence_type,action_code,result_code,summary)
     VALUES('e1','w1','86000','product_opportunity','p1','business_operation','entry-complete','completed','合成示例：录入完成'),
     ('e1retry','w1','86000','product_opportunity','p1','business_operation','entry-complete','completed','合成示例：重复记录'),
     ('e2','w1','86000','product_opportunity','p1','business_operation','market-completed','completed','合成示例：调研完成'),
     ('e3','w2','86001','product_opportunity','p1','business_operation','sample-purchased','completed','合成示例：采购完成'),
     ('bad','excluded','86000',null,null,'business_operation','entry-complete','completed','非业务验收记录');
    INSERT INTO public.result_facts(id,person_id,work_item_id,result_type,status,evidence_id) VALUES('r1','86000','w1','work_completion','validated','e1');`);
  return {pool:scoped,schema,close:async()=>{await pool.query(`DROP SCHEMA ${schema} CASCADE`);await pool.end();}};
}
