import pg from 'pg';import assert from 'node:assert/strict';import {readFile} from 'node:fs/promises';import {Readable} from 'node:stream';import {randomUUID} from 'node:crypto';
import {createIntakeStore} from '../src/services/content-intake-service.mjs';import {createSelectionDriveReceiver} from '../src/services/selection-drive-receiver.js';import {parseIntakeWorkbook} from '../src/services/selection-intake-contract.js';
const schema='test_selection_e2e_20261210',pool=new pg.Pool({connectionString:'postgres://aione_test:isolated-local-test-only@127.0.0.1:15432/aione_selection',options:'-c search_path='+schema});
try{
 assert.equal((await pool.query('SELECT current_schema() s')).rows[0].s,schema);
 for(const name of ['0210_product_discovery.sql','0215_discovery_business_closeout.sql'])await pool.query(await readFile(new URL('../../../../../data-code/migrations/'+name,import.meta.url),'utf8'));
 const filename=process.env.AIONE_REAL_1688_FILE;if(!filename)throw Error('Set the authorized actual1688 workbook path');
 const bytes=await readFile(filename),parsed=await parseIntakeWorkbook(bytes,'original.xlsx');assert.equal(parsed.rows.length,1);const source=parsed.rows[0].source;assert.equal(source.platformId,'41090405891');assert.equal(parsed.rows[0].sourceFacts.group,'默认');
 const store=createIntakeStore(pool),a=await store.authenticate(await store.issue({personId:'86000',displayName:'隔离验收86000',role:'employee'}));
 const add=async url=>(await store.intake(a,{url},randomUUID())).results[0].id;
 const native=await add(source.url),matched=await add('https://item.rakuten.co.jp/isolated-closeout/'+randomUUID());
 const cmd=(id,action,extra={})=>store.command(a,id,{action,...extra},randomUUID());
 for(const id of [native,matched]){const r=await store.detail(a,id);if(!r.owner&&!r.libraryCompletion)await cmd(id,'claim');}
 await cmd(matched,'candidate',{url:source.url});
 const file={id:'actual-workbook-'+randomUUID(),name:'original.xlsx',mimeType:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',size:bytes.length};
 const receive=createSelectionDriveReceiver({pool,listFiles:async({folderId})=>folderId==='fixture-root'?[{id:'fixture-86000',name:'86000',mimeType:'application/vnd.google-apps.folder'}]:[file],fetchFile:async()=>({stream:Readable.from([bytes])})});
 const run=()=>receive({folderId:'fixture-root',allowedMembers:['86000'],folderBindings:{'fixture-86000':'86000'}});
 const result=await run();assert.equal(result.imports[0].status,'completed',JSON.stringify(result));const saved=result.imports[0].items.find(x=>x.id);assert(saved);
 const rows=await Promise.all([native,matched].map(id=>store.detail(a,id)));for(const r of rows){assert.equal(r.selectionId,saved.id);assert(r.libraryCompletion);assert.equal(r.discoverer,'86000');assert.equal(r.importedBy,'86000');assert.equal(r.owner,'86000');}
 assert.equal(rows[0].durations.sourcingCount,0);assert.equal(rows[1].durations.sourcingCount,1);
 const count=async()=>Number((await pool.query('SELECT count(*) n FROM product_opportunities')).rows[0].n),before=await count();await run();assert.equal(await count(),before);assert.equal((await store.detail(a,matched)).selectionNo,rows[1].selectionNo);
 console.log(JSON.stringify({passed:true,scope:'actual original workbook, isolated DB, Drive transport fixture',sourceId:source.platformId,selectionNo:rows[1].selectionNo,checks:['original workbook unchanged','default group accepted by fixed86000 folder','native and matched discovery linked to same selection','people retained','auto completion','replay no duplicate','native excluded from sourcing count']}));
}finally{await pool.end();}
