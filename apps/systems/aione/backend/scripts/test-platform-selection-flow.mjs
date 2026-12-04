import assert from 'node:assert/strict';
import pg from 'pg';
const base='http://127.0.0.1:8765/api/v1/selection-workspace';
const db=new pg.Pool({connectionString:'postgres://aione_test:isolated-local-test-only@127.0.0.1:15432/aione_selection'});
assert.equal((await db.query('SELECT current_database() db')).rows[0].db,'aione_selection');
const login=await fetch('http://127.0.0.1:8765/__preview/login',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({account:'employeeA'})});
const cookie=login.headers.get('set-cookie').split(';')[0];
async function api(path,body,connector=false,status=200){const r=await fetch(base+path,{method:body===undefined?'GET':'POST',headers:{'content-type':'application/json',...(connector?{'x-aione-connector-token':'isolated-connector-test-only'}:{cookie})},body:body===undefined?undefined:JSON.stringify(body)});const j=await r.json();assert.equal(r.status,status,JSON.stringify(j));return j;}
const oldConnection=(await db.query("SELECT value FROM selection_workspace_config WHERE key='connection'")).rows[0]?.value;
try{
 const code='qat'+Date.now().toString(36);
 const data={item_name:'平台导航修复全流程隔离验收',shortNameManual:true,sourceUrl:'https://detail.1688.com/offer/'+Date.now()+'.html',custom_单个采购价:4.7,custom_单个净重g:68,custom_套装数量:1,stock_uom:'Nos',custom_国际物流方式:'空运直发（普货）',custom_中国包装方式:'原装',custom_日本包装物:'A4信封',custom_日本发货尺寸:'3cm厚',custom_实际售价:1980};
 let r=await api('/records',{data,requestKey:crypto.randomUUID()},false,201);const id=r.id,path='/records/'+encodeURIComponent(id);
 const png='iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAIAAAD91JpzAAAACXBIWXMAAAPoAAAD6AG1e1JrAAAADklEQVQImWP4DwYMEAoAU7oL9W/sIDEAAAAASUVORK5CYII=';
 await api(path+'/assets',{filename:'fixture.png',base64:png});
 await api('/batch',{action:'confirm',items:[{id,version:r.version}]});
 const command=(await db.query("SELECT id FROM selection_erp_commands WHERE selection_id=$1 AND kind='formal_number'",[id])).rows[0];
 let numberJob;
 for(let i=0;i<40&&!numberJob;i++)numberJob=(await api('/connector/commands/claim',{},true)).jobs.find(j=>j.id===command.id);
 assert(numberJob);await api('/connector/commands/'+command.id+'/result',{leaseToken:numberJob.lease_token,status:'succeeded',result:{code,memberId:'86991'}},true);
 r=await api(path);assert.equal(r.status,'confirmed');assert.equal(r.data.item_code,code);
 // Simulate only the isolated connector heartbeat; never contact ERP.
 await db.query("INSERT INTO selection_workspace_config(key,value) VALUES('connection',$1) ON CONFLICT(key) DO UPDATE SET value=EXCLUDED.value",[{lastSeen:new Date().toISOString()}]);
 const input={action:'submit',items:[{id,version:r.version}]};
 const submitted=await api('/batch',input),repeat=await api('/batch',input);
 assert.equal(submitted.items[0].id,repeat.items[0].id);
 const jobId=submitted.items[0].id;let job;
 for(let i=0;i<40&&!job;i++)job=(await api('/connector/claim',{},true)).jobs.find(j=>j.id===jobId);
 assert(job);assert.equal(job.payload.allowPublish,false);assert.equal(job.payload.allowEmail,false);assert.equal(job.payload.testOnly,true);
 await api('/connector/jobs/'+jobId+'/result',{leaseToken:job.lease_token,status:'succeeded',result:{stage:'item_created',itemCode:code,skuCount:1}},true);
 r=await api(path);assert.equal(r.status,'submitted');
 console.log('PASS isolated full selection flow: draft, image, confirm, number receipt, submit, idempotent retry, connector receipt, no publishing/email/real ERP writes');
}finally{
 if(oldConnection)await db.query("UPDATE selection_workspace_config SET value=$1 WHERE key='connection'",[oldConnection]);
 else await db.query("DELETE FROM selection_workspace_config WHERE key='connection'");
 await db.end();
}
