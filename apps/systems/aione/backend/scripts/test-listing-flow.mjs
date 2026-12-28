import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {readFile,readdir} from 'node:fs/promises';
import {gzipSync} from 'node:zlib';
import {listingFixture,standInErp} from './listing-flow-fixture.mjs';
// Bridges travel as one docker argument; Windows allows 32,767 characters per command line.
for(const name of (await readdir(new URL('.',import.meta.url))).filter(n=>/^erp-.*\.py$/.test(n)))
  assert.ok(gzipSync(await readFile(new URL(name,import.meta.url))).toString('base64').length<30000,name+' exceeds the Windows command line');
const f=await listingFixture();
try{
  const me=f.person('86001'),other=f.person('86002'),id='assignment-test-1',path='/listing-flow/records/'+id;
  const detail=async()=>(await me(path)).body;
  const send=(kind,payload={},extra={})=>me(path+'/commands','POST',{kind,payload,requestKey:randomUUID(),...extra});
  // The poll throttle is exercised by the browser; tests ask for fresh facts directly.
  const sync=async()=>{await f.pool.query('UPDATE listing_flow_state SET poll_after=now()');await f.cycle();};

  // Access follows the existing record owner and manager rules.
  assert.equal((await other(path)).status,404);
  assert.equal((await f.person('86000')(path)).status,200);
  assert.equal((await other(path+'/commands','POST',{kind:'publish',payload:{store:'test-store'},requestKey:randomUUID()})).status,404);
  assert.equal((await fetch(f.base+'/api/v1/selection-workspace/connector/listing/claim',{method:'POST'})).status,401);

  await f.cycle();
  let d=await detail();
  // Products ERP already had do not become AIONE work until an employee acts on them here.
  assert.equal((await f.pool.query("SELECT count(*)::int n FROM work_items WHERE id LIKE 'product-listing:%'")).rows[0].n,0);
  assert.equal(d.stage.step,'美工制作');assert.equal(d.stage.state,'you');assert.equal(d.connection.online,true);
  assert.equal((await send('constructor')).status,400);
  assert.equal((await send('publish',{store:''.padEnd(200,'x')})).status,400);

  // Repeated clicks start one paid batch.
  const key=randomUUID(),start=()=>me(path+'/commands','POST',{kind:'design_start',payload:{},requestKey:key});
  const [a,b]=[await start(),await start()];assert.equal(a.status,202);assert.equal(a.body.id,b.body.id);
  assert.equal((await send('design_start')).body.id,a.body.id);
  await f.cycle();await sync();
  assert.equal(f.erp.calls.filter(c=>c.kind==='design_start').length,1);
  assert.equal((await detail()).stage.label,'AI美工制作中');
  await f.erp.work();await sync();d=await detail();
  assert.equal(d.stage.step,'图片确认');assert.equal(d.state.cards.length,5);

  // Pictures are private, versioned and integrity checked.
  const main=d.state.cards.find(c=>c.type==='main'),img=c=>`${path}/images/${c.asset}?sha256=${c.sha256}`;
  assert.equal((await me(img(main))).status,202);await f.cycle();
  const shown=await me(img(main));assert.equal(shown.status,200);assert.ok(Buffer.from(shown.body.base64,'base64').length>500);
  assert.equal((await other(img(main))).status,404);
  assert.equal((await me(`${path}/images/${main.asset}?sha256=${'0'.repeat(64)}`)).status,404);

  // Human replacement, then confirming a stale set is refused by ERP and visible to the employee.
  const stale={images:d.state.cards.map(c=>({asset:c.asset,sha256:c.sha256}))};
  assert.equal((await send('image_upload',{replaces:main.asset},{file:{filename:'x.jpg',base64:Buffer.from('not an image').toString('base64')}})).status,400);
  const upload=await send('image_upload',{replaces:main.asset},{file:{filename:'手作り.jpg',base64:shown.body.base64}});assert.equal(upload.status,202);
  await f.cycle();
  assert.equal((await f.pool.query('SELECT file_bytes FROM listing_flow_commands WHERE id=$1',[upload.body.id])).rows[0].file_bytes,null);
  await send('confirm_images',stale);await f.cycle();await sync();d=await detail();
  assert.equal(d.commands[0].status,'failed');assert.match(d.commands[0].message,/已有更新/);assert.equal(d.stage.step,'图片确认');
  assert.equal(d.state.cards.find(c=>c.type==='main').manual,true);

  // One picture is corrected on the page; a renamed option with its old picture blocks confirmation.
  const others=c=>d.state.cards.filter(x=>x.slot!==c.slot).map(x=>x.asset).join(),blue=d.state.cards.find(c=>c.type==='sku'),kept=others(blue);
  for(const bad of [{items:[]},{items:[{asset:blue.asset,instruction:'短'}]},{items:[{asset:blue.asset,instruction:'按原图还原颜色',label:'一\n二'}]}])assert.equal((await send('image_revise',bad)).status,400);
  await send('image_revise',{items:[{asset:blue.asset,instruction:'前框按供应商原图还原',label:'ネイビー'}]});await f.cycle();await sync();d=await detail();
  const navy=d.state.cards.find(c=>c.slot===blue.slot);
  assert.notEqual(navy.asset,blue.asset);assert.equal(navy.option,'ネイビー');assert.equal(others(navy),kept);assert.equal(navy.versions[1].asset,blue.asset);
  assert.equal((await me(`${path}/images/${navy.sources[0].asset}?sha256=${navy.sources[0].sha256}`)).status,202);
  await send('option_rename',{asset:navy.asset,label:'ブラック'});await f.cycle();await sync();d=await detail();
  assert.equal(d.state.cards.find(c=>c.slot===blue.slot).stale,true);
  await send('image_upload',{replaces:navy.asset,label:'ブラック'},{file:{filename:'x.jpg',base64:shown.body.base64}});await f.cycle();await sync();d=await detail();
  assert.equal(d.state.cards.find(c=>c.slot===blue.slot).stale,false);

  // Product facts: versioned, private to the record, and audited under the employee's name.
  const facts=(rows,version,who=me)=>who(path+'/facts','POST',{rows,version});
  assert.equal((await facts([{label:'サイズ',value:'約10cm'}],0,other)).status,404);
  assert.deepEqual((await facts([{label:'サイズ',value:'約10cm'},{label:'素材',value:' '}],0)).body,{rows:[{label:'サイズ',value:'約10cm'}],version:1});
  assert.equal((await facts([],0)).status,409);assert.equal((await facts([{label:'a',value:'1'},{label:'a',value:'2'}],1)).status,400);
  assert.equal((await detail()).facts.version,1);

  // Confirming pictures prepares the listing but never publishes it.
  await send('confirm_images',{images:d.state.cards.map(c=>({asset:c.asset,sha256:c.sha256}))});await f.cycle();await f.erp.work();await sync();d=await detail();
  assert.equal(d.stage.label,'预检通过，等你上架');assert.equal(d.state.listing.publishAuthorized,false);assert.equal(d.work.status,'in_progress');
  assert.equal(f.erp.calls.filter(c=>c.kind==='publish').length,0);

  await send('save_attributes',{modified:d.state.modified,rows:[{row:'a2',value:'ブルー'}]});await f.cycle();await sync();d=await detail();
  assert.equal(d.state.attributes.find(a=>a.row==='a2').value,'ブルー');

  await send('publish',{store:d.state.listing.store});await f.cycle();await sync();
  assert.equal((await detail()).stage.state,'sys');
  await f.erp.work();await sync();d=await detail();
  assert.equal(d.stage.label,'上市完成');assert.equal(d.work.status,'completed');assert.equal(d.work.result_summary,d.state.listing.url);
  const evidence=(await f.pool.query("SELECT action_code,person_id,evidence_uri FROM work_evidence WHERE related_object_id=$1 AND action_code LIKE 'listing-%'",[id])).rows;
  assert.equal(evidence.find(e=>e.action_code==='listing-publish').person_id,'86001');
  assert.equal(evidence.find(e=>e.action_code==='listing-verified').evidence_uri,d.state.listing.url);
  await sync();assert.equal((await f.pool.query("SELECT count(*)::int n FROM work_evidence WHERE action_code='listing-verified'")).rows[0].n,1);

  // A lost reply is reported as unknown and is never sent again.
  const second='/listing-flow/records/assignment-test-2/commands';
  await me(second,'POST',{kind:'design_start',payload:{},requestKey:randomUUID()});
  const real=f.erp.bridge;f.erp.bridge=async(s,i)=>{const r=await real(s,i);if(i.action==='command')throw Error('timeout');return r;};
  await f.cycle();f.erp.bridge=real;await f.cycle();
  const lost=(await me('/listing-flow/records/assignment-test-2')).body;
  assert.equal(lost.commands[0].status,'unknown');assert.equal(f.erp.calls.filter(c=>c.kind==='design_start'&&c.itemCode==='TEST0002').length,1);
  // A connector that died mid-command leaves the same result after its lease ends.
  await me('/listing-flow/records/assignment-test-3/commands','POST',{kind:'design_start',payload:{},requestKey:randomUUID()});
  const claimed=await f.connectorApi('/connector/listing/claim',{});assert.equal(claimed.commands.length,1);
  await f.pool.query("UPDATE listing_flow_commands SET lease_until=now()-interval '1 second' WHERE id=$1",[claimed.commands[0].id]);
  assert.equal((await f.connectorApi('/connector/listing/claim',{})).commands.length,0);
  assert.equal((await me('/listing-flow/records/assignment-test-3')).body.commands[0].status,'unknown');

  // Pausing ERP writes keeps queued work and refuses new actions.
  process.env.AIONE_SELECTION_ERP_WRITES_ENABLED='false';
  assert.equal((await me(second,'POST',{kind:'recheck',payload:{},requestKey:randomUUID()})).status,403);
  delete process.env.AIONE_SELECTION_ERP_WRITES_ENABLED;

  const board=(await me('/listing-flow/board')).body;
  assert.equal(board.items.find(x=>x.id===id).stage.state,'ok');
  assert.ok(board.items.every(x=>x.owner==='86001'));
  // First live run: the first product acted on is the only one; held products only show their pictures.
  process.env.AIONE_LISTING_FLOW_PILOT='true';
  const boss=f.person('86000'),at=n=>'/listing-flow/records/assignment-test-'+n,send2=(n,kind='recheck',payload={})=>me(at(n)+'/commands','POST',{kind,payload,requestKey:randomUUID()});
  const code=async n=>(await me(at(n))).body.record.data.item_code;
  process.env.AIONE_LISTING_FLOW_HOLD='other, '+await code(3);
  assert.match((await send2(3)).body.error,/暂不上架/);
  assert.equal((await f.pool.query("SELECT count(*)::int n FROM selection_workspace_config WHERE key='listing-pilot'")).rows[0].n,0);
  assert.equal((await send2(2)).status,202);
  const refused=await send2(1);assert.equal(refused.status,403);assert.match(refused.body.error,/只开放一个商品/);
  assert.equal((await me(at(1))).body.trial.canSwitch,false);assert.match((await me(at(1))).body.trial.blocked,/只开放一个商品/);
  assert.equal((await me(at(1)+'/trial','POST',{})).status,403);
  assert.equal((await boss(at(1)+'/trial','POST',{})).status,409);await f.cycle();
  await f.pool.query("UPDATE listing_flow_commands SET status='succeeded' WHERE selection_id='assignment-test-2' AND status IN ('queued','processing')");
  assert.equal((await boss(at(3)+'/trial','POST',{})).status,409);
  assert.equal((await boss(at(1)+'/trial','POST',{})).status,200);
  assert.equal((await send2(2)).status,403);assert.equal((await boss(at(1))).body.trial.canOpen,true);
  assert.equal((await boss(at(1)+'/trial','POST',{open:true})).status,200);
  assert.equal((await send2(2)).status,202);assert.equal((await send2(3)).status,403);
  delete process.env.AIONE_LISTING_FLOW_PILOT;delete process.env.AIONE_LISTING_FLOW_HOLD;
  // The supervised acceptance runner reaches ERP for its one approved product only.
  const {acceptance,guard}=await import('./listing-flow-acceptance.mjs'),scope={itemCode:'REAL1',selectionId:'sel-1'},sent=[];
  assert.equal(guard({action:'command',kind:'design_start',itemCode:'REAL2',selectionId:'sel-1'},scope),false);
  assert.equal(guard({action:'command',kind:'publish',...scope},scope),false);
  assert.equal(guard({action:'command',kind:'publish',...scope},{...scope,publishItem:'REAL1'}),true);
  const stand=standInErp();stand.add('REAL1','sel-1');
  const g=await acceptance({...scope,title:'验收',port:0,bridge:(s,i)=>{sent.push(i);return stand.bridge(s,i);}}),as=g.person('86001');
  await g.cycle();
  assert.equal((await as('/listing-flow/board')).body.items.length,1);
  assert.equal((await as('/listing-flow/records/sel-1/commands','POST',{kind:'design_start',payload:{},requestKey:randomUUID()})).status,202);
  await g.cycle();assert.equal(sent.filter(i=>i.kind==='design_start').length,1);
  await as('/listing-flow/records/sel-1/commands','POST',{kind:'publish',payload:{store:'test-store'},requestKey:randomUUID()});
  await g.cycle();assert.equal(sent.some(i=>i.kind==='publish'),false);
  await g.close();
  console.log('listing flow: access, idempotence, pictures, confirmation, publish, write-back and lost replies passed');
}catch(e){console.error(e);process.exitCode=1;}finally{await f.close();process.exit(process.exitCode||0);}
