import assert from 'node:assert/strict';
import {discoveryActionsFixture} from './discovery-actions-fixture.mjs';
import {randomUUID} from 'node:crypto';
const f=await discoveryActionsFixture();let server;
try{
 server=f.app.listen(0,'127.0.0.1');await new Promise(r=>server.once('listening',r));
 const request=async(path,body,person='86000')=>{const response=await fetch('http://127.0.0.1:'+server.address().port+'/api/v1/selection-workspace/pool/'+path,{method:'POST',headers:{'content-type':'application/json','x-test-person':person},body:JSON.stringify(body)});return {status:response.status,body:await response.json()};};
 const id=f.records[0].id;
 const file=url=>({filename:'isolated-test.csv',base64:Buffer.from('商品名称,商品链接\n隔离导入商品,'+url+'\n').toString('base64')});
 const before=(await f.pool.query('SELECT count(*) n FROM product_opportunities')).rows[0].n;
 let result=await request('preflight',{discoveryId:id,file:file(f.records[3].url)});assert.equal(result.status,409,JSON.stringify(result));
 result=await request('collect',{discoveryId:id,file:file(f.records[3].url),requestKey:randomUUID()});assert.equal(result.status,409);assert.equal((await f.pool.query('SELECT count(*) n FROM product_opportunities')).rows[0].n,before);
 result=await request('preflight',{discoveryId:id,file:file(f.records[0].url)},'86001');assert.equal(result.status,403);
 result=await request('preflight',{discoveryId:id,file:file(f.records[0].url)});assert.equal(result.status,200,JSON.stringify(result));
 const body={discoveryId:id,file:file(f.records[0].url),requestKey:randomUUID()};
 result=await request('collect',body);assert.equal(result.status,201,JSON.stringify(result));assert(result.body.discovery?.selectionId);
 const first=result.body.discovery;const count=(await f.pool.query('SELECT count(*) n FROM product_opportunities')).rows[0].n;
 result=await request('collect',body);assert.equal(result.status,201);assert.deepEqual(result.body.discovery,first);assert.equal((await f.pool.query('SELECT count(*) n FROM product_opportunities')).rows[0].n,count);
 await assert.rejects(f.command('86000',id,'delete'),/选品池/);
 await f.command('86000',id,'archive');assert((await f.store.detail(f.actors['86000'],id)).archivedAt);await assert.rejects(f.command('86001',id,'unarchive'),/其他人员/);await f.command('86000',id,'unarchive');assert.equal((await f.store.detail(f.actors['86000'],id)).selectionId,first.selectionId);
 const pending=f.records[4].id;await f.command('86000',pending,'archive');result=await request('collect',{discoveryId:pending,file:file(f.records[4].url),requestKey:randomUUID()});assert.equal(result.status,409);await f.command('86000',pending,'unarchive');await f.command('86000',pending,'delete');const trash=await f.store.deleted(f.actors['86000']);assert(trash.find(r=>r.id===pending).canRestore);await f.command('86000',pending,'restore');assert.equal((await f.store.detail(f.actors['86000'],pending)).owner,null);
 console.log(JSON.stringify({passed:true,checks:['exact ID preflight and atomic mismatch rejection','claimant isolation','context import and completion','retry deduplication','archive and restore preserve linkage','archived import rejected','linked delete blocked','soft delete undo preserves history'],selection:first}));
}finally{server?.closeAllConnections();server?.close();await f.close();}
