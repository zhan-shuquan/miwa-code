import assert from 'node:assert/strict';
const base='http://127.0.0.1:8765';
let checks=0;const check=(actual,expected)=>{assert.deepEqual(actual,expected);checks++;};
for(const [id,manager,invite] of [['86000',true,true],['86004',true,false],['86009',false,false],['no-selection',false,false]]){
 const login=await fetch(base+'/__preview/login',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({account:id})});
 check(login.status,200);const cookie=login.headers.get('set-cookie').split(';')[0];
 const call=path=>fetch(base+path,{headers:{cookie}});
 const work=await call('/api/v1/work-home?limit=200');check(work.status,200);const data=await work.json();
 check(data.personId,id);check(data.scope,'related');
 check(data.items.some(x=>x.id==='platform-preview-'+id),true);
 check(data.items.some(x=>x.id.startsWith('platform-preview-')&&x.id!=='platform-preview-'+id),false);
 const cap=await call('/api/v1/employee-invitations/capabilities');check((await cap.json()).manageInvitations,invite);
 const pool=await call('/api/v1/selection-workspace/pool/bootstrap');
 if(id==='no-selection'){check(pool.status,403);check((await call('/api/v1/selection-workspace/records')).status,403);}
 else{check(pool.status,200);check((await pool.json()).permissions.manage===true,manager);}
 const all=await call('/api/v1/work-home?scope=all');check(all.status,200);
 check((await all.json()).items.some(x=>x.id.startsWith('platform-preview-')&&x.id!=='platform-preview-'+id),false);
 console.log('PASS isolated profile '+id+': personal work, private-work isolation, unchanged selection and invitation capabilities');
}
check((await fetch(base+'/api/v1/work-home')).status,401);
console.log('PASS '+checks+' isolated platform HTTP assertions');
