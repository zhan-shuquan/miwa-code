import {readFile} from 'node:fs/promises';
export const schema='test_realtime_pr262';
export const acceptanceOrigins=['https://miwa-aione-test-git-fix-discover-80e115-info-64613987s-projects.vercel.app','https://miwa-aione-test-git-fix-discover-7c6463-info-64613987s-projects.vercel.app'];
export const origin=process.env.AIONE_REALTIME_ACCEPTANCE_ORIGIN||acceptanceOrigins[0];
// Only synthetic, expiring session hashes enter the isolated database. No login
// password, session issuance endpoint, production identity or employee sync.
export function acceptanceSessions(env){
  const rows=JSON.parse(env.AIONE_REALTIME_ACCEPTANCE_SESSIONS||'null');
  if(!Array.isArray(rows)||rows.length!==3||new Set(rows.map(r=>r.personId)).size!==3)throw Error('Three isolated sessions required');
  for(const r of rows)if(!['86000','86001','86009'].includes(r.personId)||!/^([a-f0-9]{64})$/.test(r.hash)||!Number.isFinite(Date.parse(r.expiresAt))||Date.parse(r.expiresAt)>Date.now()+8*3600000)throw Error('Invalid isolated session');
  return rows;
}
export async function realtimeAcceptancePool(candidate,env=process.env){
  if(env.AIONE_ACCEPTANCE_ONLY!=='true'||env.AIONE_REALTIME_ACCEPTANCE_ENABLED!=='true')throw Error('Acceptance opt-in required');
  if(!acceptanceOrigins.includes(origin))throw Error('Unapproved acceptance origin');
  const check=async p=>{const {rows:[r]}=await p.query('SELECT current_database() AS db,current_user AS role');if(r.db!=='aione_selection_candidate'||r.role!=='aione_selection_candidate')throw Error('Realtime database isolation mismatch');};
  const searchPath='-c search_path='+schema;
  if(candidate.options?.options!==searchPath&&candidate.totalCount!==0)throw Error('Fresh candidate pool required');
  if(candidate.options?.max!==3)throw Error('Existing candidate pool limit must remain three');
  candidate.options.options=searchPath;
  candidate.options.connectionTimeoutMillis=5000;
  await check(candidate);
  const sessions=acceptanceSessions(env),pool=candidate;
  const c=await pool.connect();
  try{
    await check(c);await c.query("SELECT pg_advisory_lock(hashtext('realtime-acceptance-bootstrap'))");
    const ready=(await c.query("SELECT has_schema_privilege(current_user,oid,'USAGE') AND has_schema_privilege(current_user,oid,'CREATE') AS allowed FROM pg_namespace WHERE nspname=$1",[schema])).rows[0];
    if(!ready?.allowed)throw Error('Prepare only the dedicated realtime acceptance schema before deployment');
    const isolated=s=>s.replaceAll('public.',schema+'.').replaceAll("'public'","'"+schema+"'");
    const sql=async name=>isolated(await readFile(new URL('../../../../../../data-code/migrations/'+name,import.meta.url),'utf8'));
    for(const name of ['0005_identity_foundation.sql','0206_employee_auth.sql','0207_employee_activation.sql','0208_invitation_email_verification.sql'])await c.query(await sql(name));
    await c.query((await sql('0007_person_login_emails.sql')).split('-- Current AIONE business login alias')[0]+'COMMIT;');
    await c.query('CREATE TABLE IF NOT EXISTS selection_workspace_config(key text primary key,value jsonb); CREATE TABLE IF NOT EXISTS product_opportunities(id text PRIMARY KEY,selection_no text,source_url text,selection_workspace jsonb,archived_at timestamptz,record_version integer default 1,updated_at timestamptz); CREATE TABLE IF NOT EXISTS selection_identity_keys(identity_key text PRIMARY KEY,selection_id text)');
    for(const name of ['0210_product_discovery.sql','0214_device_authorization.sql','0215_discovery_business_closeout.sql'])await c.query(await sql(name));
    const employees=sessions.map(s=>({memberId:s.personId,employeeId:'SYNTHETIC-'+s.personId,name:'隔离验收'+s.personId,status:'Active',loginEnabled:true,loginEmail:s.personId+'@example.invalid',loginEmailVerified:true,platformPermissions:{manageInvitations:false},permissionsManaged:true,businessPermissions:{research:true,collect:true,assign:false,manage:false,manageGrants:false}}));
    for(const e of employees){
      await c.query("INSERT INTO people(id,display_name,status,metadata) VALUES($1,$2,'active',$3) ON CONFLICT DO NOTHING",[e.memberId,e.name,{erpEmployeeId:e.employeeId,synthetic:true}]);
      await c.query('INSERT INTO aione_auth_credentials(person_id,must_change,auth_epoch) VALUES($1,false,1) ON CONFLICT DO NOTHING',[e.memberId]);
    }
    for(const [key,value] of Object.entries({'erp-employees':{authSchemaVersion:1,permissionsSchemaVersion:1,platformPermissionsSchemaVersion:1,receivedAt:new Date().toISOString(),employees},'pool-grants':Object.fromEntries(employees.map(e=>[e.memberId,e.businessPermissions])),'connector-health':{state:'succeeded',lastSuccessAt:new Date().toISOString()}}))await c.query('INSERT INTO selection_workspace_config VALUES($1,$2) ON CONFLICT(key) DO UPDATE SET value=EXCLUDED.value',[key,value]);
    for(const s of sessions)await c.query("INSERT INTO aione_auth_sessions(token_hash,person_id,auth_epoch,method,purpose,expires_at) VALUES($1,$2,1,'password','business',$3) ON CONFLICT DO NOTHING",[s.hash,s.personId,s.expiresAt]);
  }catch(e){await c.query('ROLLBACK').catch(()=>{});throw e;}
  finally{await c.query("SELECT pg_advisory_unlock(hashtext('realtime-acceptance-bootstrap'))").catch(()=>{});c.release();}
  return pool;
}
