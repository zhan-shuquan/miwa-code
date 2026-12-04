import pg from 'pg';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {randomUUID} from 'node:crypto';
export async function activationFixture(){
  if(process.env.NODE_ENV==='production')throw Error('Isolated only');
  const pool=new pg.Pool({connectionString:'postgres://aione_test:isolated-local-test-only@127.0.0.1:15432/aione_activation_test'});
  assert.equal((await pool.query('SELECT current_database() AS db')).rows[0].db,'aione_activation_test');
  for(const migration of ['0005_identity_foundation.sql','0206_employee_auth.sql','0207_employee_activation.sql','0208_invitation_email_verification.sql'])await pool.query(await readFile(new URL('../../../../../data-code/migrations/'+migration,import.meta.url),'utf8'));
  // Use real alias schema without the migration's production 86000 seed.
  const aliases=await readFile(new URL('../../../../../data-code/migrations/0007_person_login_emails.sql',import.meta.url),'utf8');
  await pool.query(aliases.split('-- Current AIONE business login alias')[0]+'COMMIT;');
  await pool.query('CREATE TABLE IF NOT EXISTS selection_workspace_config(key text primary key,value jsonb)');
  const employees=[];
  const zero={research:false,collect:false,assign:false,manage:false,manageGrants:false};
  const put=(key,value)=>pool.query('INSERT INTO selection_workspace_config(key,value) VALUES($1,$2) ON CONFLICT(key) DO UPDATE SET value=EXCLUDED.value',[key,value]);
  async function sync(){
    await put('erp-employees',{authSchemaVersion:1,permissionsSchemaVersion:1,platformPermissionsSchemaVersion:1,receivedAt:new Date().toISOString(),employees});
    await put('pool-grants',Object.fromEntries(employees.map(e=>[e.memberId,e.businessPermissions])));
    await put('connector-health',{state:'succeeded',lastSuccessAt:new Date().toISOString()});
  }
  async function add(){
    const id='TEST-ACT-'+randomUUID();
    const e={memberId:id,employeeId:'HR-'+id,name:'隔离激活测试员工',status:'Active',loginEnabled:true,loginEmail:id.toLowerCase()+'@example.invalid',loginEmailVerified:true,platformPermissions:{manageInvitations:false},permissionsManaged:true,businessPermissions:{...zero}};
    await pool.query("INSERT INTO people(id,display_name,status,metadata) VALUES($1,'隔离激活测试员工','active',$2)",[id,{erpEmployeeId:e.employeeId}]);
    employees.push(e);await sync();return e;
  }
  return {pool,add,sync,put,employees};
}
