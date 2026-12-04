import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import express from 'express';
import {activationFixture} from './activation-test-fixture.mjs';
import {createEmployeeAuthService} from '../src/auth/employee-auth-service.js';
import {createEmployeeAuthHttp,SESSION_COOKIE} from '../src/http/employee-auth.js';
import {createEmployeeAuthAdminRouter} from '../src/routes/employee-auth-admin.js';
import {synchronizeEmployeeIdentities} from '../src/auth/erp-employee-identities.js';
import {invitationEmailProof} from '../src/auth/invitation-email-proof.js';
const f=await activationFixture(),{pool}=f,ids=[],s=createEmployeeAuthService(pool,{invitationMemberIds:ids});
const password='This synthetic employee controls their password!';
const done=[];let server;
// Service copies its scope, so instantiate after each new fixture member.
const service=e=>createEmployeeAuthService(pool,{invitationMemberIds:[e.memberId]});
async function unverified(){const e=await f.add();e.loginEmailVerified=false;e.loginEmails=[];await f.sync();return e;}
const issue=(e,extra={})=>service(e).issueActivation({personId:e.memberId,email:e.loginEmail,actor:'test-company-admin',requestId:randomUUID(),verifyEmail:true,...extra});
const complete=(e,i,extra={})=>service(e).activate({token:i.token,memberId:e.memberId,email:e.loginEmail,newPassword:password,address:randomUUID(),...extra});
async function test(name,fn){await fn();done.push(name);}
try{
 await test('company invitation provisions existing ERP employee, not verified until consumption',async()=>{
  const e=await unverified();await pool.query('DELETE FROM people WHERE id=$1',[e.memberId]);
  const i=await issue(e);
  assert.equal(await invitationEmailProof(pool,e),null);
  assert.equal((await pool.query('SELECT count(*)::int n FROM person_login_emails WHERE person_id=$1',[e.memberId])).rows[0].n,0);
  await assert.rejects(service(e).login({account:e.memberId,password,address:randomUUID()}));
  const info=await service(e).activationInfo({token:i.token,address:randomUUID()});assert.equal(info.email,e.loginEmail);
  const result=await complete(e,i);assert.ok(result.session.token);
  assert.equal((await service(e).session(result.session.token)).identity.personId,e.memberId);
  assert.ok(await invitationEmailProof(pool,e));
  assert.equal((await service(e).login({account:e.loginEmail,password,address:randomUUID()})).identity.personId,e.memberId);
  const grants=(await pool.query("SELECT value FROM selection_workspace_config WHERE key='pool-grants'")).rows[0].value[e.memberId];assert.deepEqual(grants,e.businessPermissions);
  await synchronizeEmployeeIdentities(pool,{employees:f.employees});
  assert.equal(e.loginEmailVerified,true);
  assert.equal((await pool.query('SELECT status FROM person_login_emails WHERE person_id=$1',[e.memberId])).rows[0].status,'active');
  await assert.rejects(complete(e,i));
 });
 await test('existing credentials, identities and grants of another employee remain unchanged',async()=>{
  const other=await f.add();const before=JSON.stringify((await pool.query('SELECT * FROM people WHERE id=$1',[other.memberId])).rows);
  const e=await unverified();e.businessPermissions.research=true;e.businessPermissions.collect=true;await f.sync();
  await complete(e,await issue(e));
  assert.equal(JSON.stringify((await pool.query('SELECT * FROM people WHERE id=$1',[other.memberId])).rows),before);
  assert.equal((await pool.query('SELECT count(*)::int n FROM aione_auth_credentials WHERE person_id=$1',[other.memberId])).rows[0].n,0);
  assert.deepEqual((await pool.query("SELECT value FROM selection_workspace_config WHERE key='pool-grants'")).rows[0].value[e.memberId],e.businessPermissions);
 });
 await test('email verification mode requires explicit server scope, old verified flow remains intact',async()=>{
  const e=await unverified();await assert.rejects(createEmployeeAuthService(pool).issueActivation({personId:e.memberId,email:e.loginEmail,actor:'hr',requestId:randomUUID(),verifyEmail:true}));
  await assert.rejects(s.issueActivation({personId:e.memberId,email:e.loginEmail,actor:'hr',requestId:randomUUID(),verifyEmail:true}));
  await assert.rejects(issue(e,{verifyEmail:false}));
 });
 await test('email conflict and identity conflict roll back provisioning',async()=>{
  const e=await unverified(),other=await f.add();other.loginEmail=e.loginEmail;await f.sync();
  await assert.rejects(issue(e));other.loginEmail=other.memberId.toLowerCase()+'@example.invalid';await f.sync();
  await pool.query('UPDATE people SET primary_email=$2 WHERE id=$1',[other.memberId,e.loginEmail]);await assert.rejects(issue(e));
  await pool.query('UPDATE people SET primary_email=NULL WHERE id=$1',[other.memberId]);
  await pool.query("UPDATE people SET metadata='{}' WHERE id=$1",[e.memberId]);await assert.rejects(issue(e));
 });
 await test('expiry, resend and revoked session epoch invalidate email proof',async()=>{
  const e=await unverified(),a=await issue(e);await pool.query("UPDATE aione_activation_invitations SET expires_at=now()-interval '1 second' WHERE id=$1",[a.id]);await assert.rejects(complete(e,a));
  const b=await issue(e),c=await issue(e);await assert.rejects(complete(e,b));
  await service(e).revokeAll({personId:e.memberId,actor:'hr'});await assert.rejects(complete(e,c));
  const final=await issue(e);await complete(e,final);assert.ok(await invitationEmailProof(pool,e));
  await service(e).revokeAll({personId:e.memberId,actor:'hr'});assert.equal(await invitationEmailProof(pool,e),null);
 });
 await test('changed employee email and disabled employee cannot activate',async()=>{
  const e=await unverified(),i=await issue(e),email=e.loginEmail;e.loginEmail='new-'+email;await f.sync();await assert.rejects(complete(e,i));
  e.loginEmail=email;e.loginEnabled=false;await f.sync();await assert.rejects(complete(e,i));
  e.loginEnabled=true;await f.sync();await complete(e,i);
 });
 await test('concurrent consumption creates one session and one verification',async()=>{
  const e=await unverified(),i=await issue(e);const r=await Promise.allSettled([complete(e,i),complete(e,i)]);assert.equal(r.filter(x=>x.status==='fulfilled').length,1);
  assert.equal((await pool.query('SELECT count(*)::int n FROM aione_auth_sessions WHERE person_id=$1',[e.memberId])).rows[0].n,1);
 });
 await test('failed session transaction rolls back password, proof and invitation consumption',async()=>{
  const e=await unverified(),i=await issue(e);
  const broken={query:pool.query.bind(pool),connect:async()=>{const c=await pool.connect();return {release:()=>c.release(),query:(sql,args)=>{if(sql.startsWith('INSERT INTO aione_auth_sessions'))throw Error('test failure');return c.query(sql,args);}};}};
  await assert.rejects(createEmployeeAuthService(broken,{invitationMemberIds:[e.memberId]}).activate({token:i.token,memberId:e.memberId,email:e.loginEmail,newPassword:password,address:randomUUID()}));
  assert.equal(await invitationEmailProof(pool,e),null);assert.equal((await pool.query('SELECT password_hash FROM aione_auth_credentials WHERE person_id=$1',[e.memberId])).rows[0].password_hash,null);
  await complete(e,i);
 });
 await test('HTTP completion returns only secure cookie; status exposes matching proof to ERP',async()=>{
  const e=await unverified(),origin='https://invite.example.invalid',adminToken='isolated-admin-invitation-token-000000';
  const app=express();app.use(express.json({limit:'8kb'}));
  app.use('/auth',createEmployeeAuthHttp(pool,{origins:[origin],activationEnabled:true,invitationMemberIds:[e.memberId]}).router);
  app.use('/admin',createEmployeeAuthAdminRouter(pool,{managementToken:adminToken,activationEnabled:true,invitationMemberIds:[e.memberId]}));
  server=app.listen(0,'127.0.0.1');await new Promise(r=>server.once('listening',r));const url='http://127.0.0.1:'+server.address().port;
  const post=(p,body,headers={})=>fetch(url+p,{method:'POST',headers:{'content-type':'application/json',origin,'x-aione-request':'1',...headers},body:JSON.stringify(body)});
  const i=await issue(e),res=await post('/auth/activation/complete',{token:i.token,memberId:e.memberId,email:e.loginEmail,newPassword:password});assert.equal(res.status,200);
  assert.deepEqual(await res.json(),{ok:true,signedIn:true});const cookie=res.headers.get('set-cookie');assert.ok(cookie.includes(SESSION_COOKIE+'=')&&cookie.includes('HttpOnly; Secure; SameSite=Lax'));
  const status=await post('/admin/status',{personIds:[e.memberId]},{'x-aione-connector-token':adminToken});assert.equal(status.status,200);
  const body=await status.json();assert.equal(body.employees[0].emailVerification.email,e.loginEmail);assert.equal(body.employees[0].emailVerification.employee_id,e.employeeId);
  await new Promise(r=>server.close(r));server=null;
 });
 console.log(JSON.stringify({passed:done.length,cases:done,scope:'isolated database only'},null,2));
}finally{if(server)await new Promise(r=>server.close(r));await pool.end();}
