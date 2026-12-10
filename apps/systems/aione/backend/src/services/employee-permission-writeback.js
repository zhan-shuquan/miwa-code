import {randomUUID} from 'node:crypto';
import {fail} from './selection-workspace-contract.js';

export const businessKeys=['research','collect','assign','manage'];
const prefix='employee-permission-command:';
const fresh=v=>Number.isFinite(Date.parse(v))&&Date.now()-Date.parse(v)<180000&&Date.parse(v)-Date.now()<5000;
const same=(a,b)=>businessKeys.every(k=>a?.[k]===b?.[k]);
export function createEmployeePermissionWriteback({pool,enabled=()=>process.env.AIONE_EMPLOYEE_PERMISSION_WRITEBACK==='true'}){
 const config=async(c,key)=>(await c.query('SELECT value FROM selection_workspace_config WHERE key=$1',[key])).rows[0]?.value;
 const save=async(c,command)=>c.query(`INSERT INTO selection_workspace_config(key,value) VALUES($1,$2::jsonb)
 ON CONFLICT(key) DO UPDATE SET value=EXCLUDED.value`,[prefix+command.id,JSON.stringify(command)]);
 async function context(c,identity,inFlight=false){
  if(!enabled())fail('员工业务权限写回尚未启用',503);
  if(identity?.identitySource!=='canonical_database')fail('请使用本人正式账号',403);
  const snapshot=await config(c,'erp-employees'),health=await config(c,'connector-health');
  if(snapshot?.permissionsSchemaVersion!==1||!fresh(snapshot.receivedAt)||!fresh(health?.lastSuccessAt)||!(health?.state==='succeeded'||inFlight&&health?.state==='started'))fail('人员同步暂不可用，请稍后重试',503);
  const actor=snapshot.employees.find(e=>e.memberId===identity.personId);
  if(!actor||actor.status!=='Active'||!actor.loginEnabled||actor.businessPermissions?.manageGrants!==true)fail('仅授权管理人员可以修改员工业务权限',403);
  return {snapshot,actor};
 }
 const activated=async(c,ids)=>new Set((await c.query('SELECT person_id FROM aione_auth_credentials WHERE person_id=ANY($1::text[]) AND (password_hash IS NOT NULL OR activated_at IS NOT NULL)',[ids])).rows.map(r=>r.person_id));
 async function list(identity){
  const {snapshot}=await context(pool,identity),active=await activated(pool,snapshot.employees.map(e=>e.memberId));
  return {employees:snapshot.employees.map(e=>({memberId:e.memberId,name:e.name,version:e.version,
   editable:e.status==='Active'&&e.loginEnabled===true&&active.has(e.memberId),
   business:Object.fromEntries(businessKeys.map(k=>[k,e.businessPermissions?.[k]===true]))})),receivedAt:snapshot.receivedAt};
 }
 async function submit(identity,body){
  if(!body||Object.keys(body).some(k=>k!=='changes')||!Array.isArray(body.changes)||!body.changes.length||body.changes.length>100||body.changes.some(x=>!x||typeof x.memberId!=='string'))fail('权限变更格式无效');
  const c=await pool.connect();try{
   await c.query('BEGIN');await c.query("SELECT pg_advisory_xact_lock(hashtext('employee-permission-writeback'))");
   const {snapshot,actor}=await context(c,identity),active=await activated(c,body.changes.map(x=>x.memberId));
   const pending=(await c.query("SELECT value FROM selection_workspace_config WHERE key LIKE 'employee-permission-command:%' AND value->>'status' IN ('queued','applied')")).rows.map(r=>r.value);
   const seen=new Set(),commands=[];
   for(const change of body.changes){
    if(!change||Object.keys(change).some(k=>!['memberId','version','business'].includes(k))||!change.business||Object.keys(change.business).length!==4||businessKeys.some(k=>typeof change.business[k]!=='boolean')||seen.has(change.memberId))fail('只能修改四项日常业务权限');
    seen.add(change.memberId);const employee=snapshot.employees.find(e=>e.memberId===change.memberId);
    if(!employee||employee.status!=='Active'||!employee.loginEnabled||!active.has(change.memberId))fail('未激活或离职账号不能在此启用',403);
    if(employee.version!==change.version)fail('人员资料已变化，请刷新后重试',409);
    if(same(employee.businessPermissions,change.business))continue;
    if(pending.some(p=>p.memberId===change.memberId&&Date.parse(p.expiresAt)>Date.now()&&!(p.status==='applied'&&Date.parse(snapshot.receivedAt)>=Date.parse(p.appliedAt)&&same(employee.businessPermissions,p.business)&&employee.businessPermissions?.manageGrants===p.before?.manageGrants)))fail('该员工已有待同步权限变更',409);
    const command={id:randomUUID(),memberId:employee.memberId,employeeId:employee.employeeId,actor:actor.memberId,actorEmployeeId:actor.employeeId,
     expectedVersion:employee.version,before:employee.businessPermissions,business:change.business,status:'queued',createdAt:new Date().toISOString(),expiresAt:new Date(Date.now()+900000).toISOString()};
    await save(c,command);commands.push(command.id);
   }
   await c.query('COMMIT');return {requestIds:commands,status:commands.length?'queued':'unchanged'};
  }catch(e){await c.query('ROLLBACK');throw e;}finally{c.release();}
 }
 async function status(identity,ids){
  const {snapshot}=await context(pool,identity);
  if(!Array.isArray(ids)||ids.length>100||ids.some(id=>typeof id!=='string'||!/^[a-f0-9-]{36}$/.test(id)))fail('请求编号无效');
  const results=[];
  for(const id of ids){const command=await config(pool,prefix+id);if(!command)fail('权限请求不存在',404);
   const e=snapshot.employees.find(e=>e.memberId===command.memberId);
   const confirmed=command.status==='applied'&&Date.parse(snapshot.receivedAt)>=Date.parse(command.appliedAt)&&same(e?.businessPermissions,command.business)&&e?.businessPermissions?.manageGrants===command.before?.manageGrants;
   results.push({id,memberId:command.memberId,status:confirmed?'synced':command.status==='queued'&&Date.parse(command.expiresAt)<Date.now()?'expired':command.status,message:command.message||null});
  }return {requests:results};
 }
 async function commands(){
  if(!enabled())return {commands:[]};
  const rows=(await pool.query("SELECT value FROM selection_workspace_config WHERE key LIKE 'employee-permission-command:%' AND value->>'status'='queued' AND value->>'expiresAt'>$1 ORDER BY value->>'createdAt' LIMIT 100",[new Date().toISOString()])).rows;
  const allowed=[];for(const {value} of rows){if(Date.parse(value.expiresAt)<Date.now())continue;
   try{const {snapshot}=await context(pool,{identitySource:'canonical_database',personId:value.actor},true);
    const target=snapshot.employees.find(e=>e.memberId===value.memberId);
    const active=await activated(pool,[value.memberId]);
    if(target?.status==='Active'&&target.loginEnabled===true&&active.has(value.memberId))allowed.push(value);
   }catch{/* ERP also rechecks the current actor before writing. */}}
  return {commands:allowed};
 }
 async function receipt(body){
  if(!body||!/^[a-f0-9-]{36}$/.test(body.id)||!['applied','rejected'].includes(body.status))fail('权限回执无效');
  const c=await pool.connect();try{await c.query('BEGIN');const r=await c.query('SELECT value FROM selection_workspace_config WHERE key=$1 FOR UPDATE',[prefix+body.id]);const command=r.rows[0]?.value;if(!command)fail('权限请求不存在',404);
   if(command.status==='queued'){command.status=body.status;command.message=body.status==='rejected'?'人员或授权已变化，请刷新后重新保存':null;command.appliedAt=new Date().toISOString();await save(c,command);}
   await c.query('COMMIT');return {ok:true};
  }catch(e){await c.query('ROLLBACK');throw e;}finally{c.release();}
 }
 return {list,submit,status,commands,receipt};
}
