import assert from 'node:assert/strict';
import pg from 'pg';
import {randomUUID} from 'node:crypto';
import {requestReportFiles} from '../src/services/selection-report-files.js';

// Fixed isolated database; never inherit production credentials.
const port=process.env.AIONE_ISOLATED_TEST_PORT==='15432'?15432:55432;
const db=new pg.Client({connectionString:`postgres://aione_test:isolated-local-test-only@127.0.0.1:${port}/aione_selection`});
await db.connect();
try {
  await db.query('BEGIN');
  for(const table of ['product_opportunities','selection_workspace_assets','selection_erp_commands'])
    await db.query(`CREATE TEMP TABLE ${table} (LIKE public.${table} INCLUDING ALL) ON COMMIT DROP`);
  const id='isolated-report:'+randomUUID(),assetId=randomUUID();
  const report={assetId,generatedAt:'2026-11-30T10:00:00Z',fingerprint:'abcdef123456'};
  const record={id,selection_no:'qat261130999',owner_person_id:'86991',record_version:3,selection_workspace:{status:'draft',data:{},marketReports:[report]}};
  await db.query("INSERT INTO product_opportunities(id,source_platform,title) VALUES($1,'manual','isolated report fixture')",[id]);
  await db.query("INSERT INTO selection_workspace_assets(id,selection_id,filename,content_type,bytes,sha256,position) VALUES($1,$2,'fixture.pdf','application/pdf',$3,'testhash',0)",[assetId,id,Buffer.from('%PDF-test')]);
  assert.deepEqual(await requestReportFiles(db,record,'86991'),[]);
  record.selection_workspace.status='submitted';
  record.selection_workspace.formalNumber={code:'qat999'};
  const [first]=await requestReportFiles(db,record,'86991');
  const [again]=await requestReportFiles(db,record,'86991');
  assert.equal(first.id,again.id);
  let job=(await db.query('SELECT * FROM selection_erp_commands WHERE id=$1',[first.id])).rows[0];
  assert.equal(job.kind,'product_files');
  assert.equal(job.payload.owner,'86991');
  assert.equal(job.payload.reportOnly,true);
  assert.equal(job.payload.allowPublish,false);
  assert.equal(job.payload.data.item_code,'qat999');
  await db.query("UPDATE selection_erp_commands SET status='failed' WHERE id=$1",[first.id]);
  assert.equal((await requestReportFiles(db,record,'86991'))[0].status,'queued');
  await db.query("UPDATE selection_erp_commands SET status='succeeded' WHERE id=$1",[first.id]);
  assert.equal((await requestReportFiles(db,record,'86991'))[0].status,'succeeded');
  assert.equal(Number((await db.query('SELECT count(*) FROM selection_erp_commands')).rows[0].count),1);
  console.log('PASS report deferred archive, employee owner, same-job retry and completed-job preservation');
} finally {await db.query('ROLLBACK');await db.end();}
