import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {Readable} from 'node:stream';
import pg from 'pg';
import {createSelectionDriveReceiver} from '../src/services/selection-drive-receiver.js';
const schema='test_selection_e2e_20261210';
const pool=new pg.Pool({connectionString:'postgres://aione_test:isolated-local-test-only@127.0.0.1:15432/aione_selection',options:'-c search_path='+schema});
try{
 assert.equal((await pool.query('SELECT current_schema() s')).rows[0].s,schema);
 const migration=await readFile(new URL('../../../../../data-code/migrations/0092_selection_drive_inbox_import.sql',import.meta.url),'utf8');
 await pool.query(migration.match(/CREATE TABLE IF NOT EXISTS public\.selection_import_batches \([\s\S]*?\n\);/)[0].replace('public.',''));
 const source=String(Date.now()),file={id:'isolated-file-'+source,name:'1688-fixture.csv',modifiedTime:'2026-12-10T00:00:00Z',mimeType:'text/csv'};
 let bytes=Buffer.from('商品标题,商品ID,商品链接,平台,所属分组,商品价格\n隔离Drive商品,'+source+',https://detail.1688.com/offer/'+source+'.html,1688,86000,12\n未关联人员,123,https://detail.1688.com/offer/123.html,1688,未知人员,9');
 const receive=createSelectionDriveReceiver({pool,listFiles:async()=>[file],fetchFile:async()=>({stream:Readable.from([bytes])})});
 const run=()=>receive({folderId:'isolated-folder',allowedMembers:['86000']});
 const first=await run(),items=first.imports[0].items;assert.equal(items[0].state,'created');assert.equal(items[1].state,'unresolved');const id=items[0].id;
 const row=async()=>(await pool.query('SELECT * FROM product_opportunities WHERE id=$1',[id])).rows[0];
 const original=await row();assert.equal(original.created_by_person_id,'86000');assert.equal(original.owner_person_id,null);
 const count=async()=>Number((await pool.query('SELECT count(*) n FROM product_opportunities')).rows[0].n);const before=await count();await run();assert.equal(await count(),before);
 const ws=original.selection_workspace;ws.data.custom_单个采购价=99;ws.data.skus=[{id:'preserved',code:'sku-one'}];ws.assessments.market.keyword='已填写调研';
 await pool.query('UPDATE product_opportunities SET owner_person_id=$2,selection_workspace=$3 WHERE id=$1',[id,'86000',ws]);
 bytes=Buffer.from(bytes.toString().replace(',86000,12',',86000,17'));await run();
 const changed=await row();assert.equal(changed.selection_no,original.selection_no);assert.equal(changed.owner_person_id,'86000');assert.equal(changed.selection_workspace.data.custom_单个采购价,99);assert.equal(changed.selection_workspace.data.skus[0].id,'preserved');assert.equal(changed.selection_workspace.assessments.market.keyword,'已填写调研');assert.equal(changed.selection_workspace.pool.sourceFacts.referencePrice,'17');assert.equal(await count(),before);
 console.log(JSON.stringify({passed:true,id,checks:['same collector and original object','source group resolves86000; unknown held','repeated delivery creates no duplicate','source refresh preserves number, owner, price, SKU, market research'],transport:'injected fixture; live Google Drive still requires cloud execution'}));
}finally{await pool.end();}
