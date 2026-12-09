import assert from 'node:assert/strict';import {readFile} from 'node:fs/promises';import {activationFixture} from './activation-test-fixture.mjs';
const schema='test_discovery_migration_'+crypto.randomUUID().replaceAll('-','');const f=await activationFixture({schema});
try {
 const read=name=>readFile(new URL('../../../../../data-code/migrations/'+name,import.meta.url),'utf8');
 const legacy=await read('0080_p0_direct_listing_foundation.sql');
 const core=await read('0010_core_business_model.sql');
 for(const name of ['organizations','businesses']){const sql=core.match(new RegExp('CREATE TABLE IF NOT EXISTS public\\.'+name+' \\([\\s\\S]*?\\n\\);'))?.[0];assert(sql);await f.pool.query(sql.replaceAll('public.',schema+'.'));}
 // Exact pre-existing main table definitions, not a substitute discovery schema.
 for(const name of ['product_categories','product_opportunities']){
  const sql=legacy.match(new RegExp('CREATE TABLE IF NOT EXISTS public\\.'+name+' \\([\\s\\S]*?\\n\\);'))?.[0];assert(sql);await f.pool.query(sql.replaceAll('public.',schema+'.'));
 }
 const employee=await f.add();const before=(await f.pool.query('SELECT * FROM people ORDER BY id')).rows;
 for(let pass=0;pass<2;pass++)for(const name of ['0210_product_discovery.sql','0214_device_authorization.sql'])await f.pool.query(await read(name));
 assert.deepEqual((await f.pool.query('SELECT * FROM people ORDER BY id')).rows,before);
 const fks=await f.pool.query("SELECT conname FROM pg_constraint WHERE conrelid='discovery_selection_links'::regclass AND contype='f'");assert.equal(fks.rowCount,2);
 await assert.rejects(f.pool.query("INSERT INTO discovery_selection_links VALUES('missing','missing','missing',now())"),e=>e.code==='23503');
 assert((await f.pool.query('SELECT id FROM people WHERE id=$1',[employee.memberId])).rowCount);
 console.log('PASS exact 0210/0214 replay twice, real main prerequisite definitions, FK enforcement, unchanged synthetic people; local isolated schema only');
}finally{await f.pool.end();}
