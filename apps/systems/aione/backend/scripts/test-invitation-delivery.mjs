import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import express from 'express';
import {activationFixture} from './activation-test-fixture.mjs';
import {createEmployeeAuthService} from '../src/auth/employee-auth-service.js';
import {createEmployeeInvitationDelivery} from '../src/services/employee-invitation-delivery.js';
import {createEmployeeInvitationsRouter} from '../src/routes/employee-invitations.js';
import {invitationMessage,createInvitationMailer} from '../src/integrations/invitation-mail.js';
const f=await activationFixture(),{pool}=f,done=[];
await pool.query(await readFile(new URL('../../../../../data-code/migrations/0209_invitation_delivery.sql',import.meta.url),'utf8'));
const mails=[],mailer={ready:true,send:async m=>{mails.push(m);return {id:'fake-'+mails.length};}};
const make=e=>createEmployeeInvitationDelivery(pool,{memberIds:[e.memberId],mailer});
const body=e=>({memberId:e.memberId,requestId:randomUUID()});
async function test(n,fn){await fn();done.push(n);}
let server;
try{
 await test('one click sends only ERP email, 24h invite, no plaintext in response or receipt, employee login works',async()=>{
  const e=await f.add(),other=await f.add();e.loginEmailVerified=false;await f.sync();
  const before=JSON.stringify((await pool.query('SELECT * FROM people WHERE id=$1',[other.memberId])).rows);
  const s=make(e),b=body(e),r=await s.send({...b,email:'attacker@example.invalid',expiresHours:72},'admin');
  assert.equal(r.state,'sent');assert.equal(mails.at(-1).email,e.loginEmail);
  assert.ok(Math.abs(new Date(r.expiresAt)-Date.now()-86400000)<3000);
  assert.ok(!JSON.stringify(r).includes(mails.at(-1).token));
  const repeat=await s.send(b,'admin');assert.equal(repeat.state,'sent');assert.equal(mails.length,1);
  const auth=createEmployeeAuthService(pool,{invitationMemberIds:[e.memberId]});
  const result=await auth.activate({token:mails.at(-1).token,memberId:e.memberId,email:e.loginEmail,newPassword:'A synthetic employee password only!',address:randomUUID()});
  assert.equal((await auth.session(result.session.token)).identity.personId,e.memberId);
  assert.equal(JSON.stringify((await pool.query('SELECT * FROM people WHERE id=$1',[other.memberId])).rows),before);
  assert.deepEqual((await pool.query("SELECT value FROM selection_workspace_config WHERE key='pool-grants'")).rows[0].value[e.memberId],e.businessPermissions);
 });
 await test('missing mail config does not create invitation or alter credentials',async()=>{
  const e=await f.add(),s=createEmployeeInvitationDelivery(pool,{memberIds:[e.memberId],mailer:{ready:false}});
  await assert.rejects(s.send(body(e),'admin'),/尚未配置/);
  assert.equal((await pool.query('SELECT count(*)::int n FROM aione_activation_invitations WHERE person_id=$1',[e.memberId])).rows[0].n,0);
 });
 await test('outside scope, disabled and already activated employees cannot receive invitation',async()=>{
  const e=await f.add(),s=make(e);await assert.rejects(s.send({memberId:'other',requestId:randomUUID()},'admin'));
  e.loginEnabled=false;await f.sync();await assert.rejects(s.send(body(e),'admin'));
  e.loginEnabled=true;await f.sync();await pool.query('INSERT INTO aione_auth_credentials(person_id,activated_at) VALUES($1,now())',[e.memberId]);
  const n=mails.length;await assert.rejects(s.send(body(e),'admin'));assert.equal(mails.length,n);
 });
 await test('parallel requests produce one mail; resend requires explicit action and replaces old token',async()=>{
  const e=await f.add(),s=make(e),b=body(e),n=mails.length;
  const results=await Promise.allSettled([s.send(b,'admin'),s.send(body(e),'admin')]);assert.equal(results.filter(r=>r.status==='fulfilled').length,1);assert.equal(mails.length,n+1);
  const old=mails.at(-1).token;await assert.rejects(s.send(body(e),'admin'),/重发/);
  await pool.query("UPDATE aione_invitation_deliveries SET created_at=now()-interval '2 minutes' WHERE person_id=$1",[e.memberId]);
  await s.send({...body(e),resend:true},'admin');
  const auth=createEmployeeAuthService(pool,{invitationMemberIds:[e.memberId]});await assert.rejects(auth.activationInfo({token:old,address:randomUUID()}));
  assert.equal((await auth.activationInfo({token:mails.at(-1).token,address:randomUUID()})).memberId,e.memberId);
 });
 await test('timeout is unknown, retry same request cannot send a second message',async()=>{
  const e=await f.add();let calls=0;const s=createEmployeeInvitationDelivery(pool,{memberIds:[e.memberId],mailer:{ready:true,send:async()=>{calls++;throw Error('timeout');}}}),b=body(e);
  await assert.rejects(s.send(b,'admin'));assert.equal((await s.send(b,'admin')).state,'unknown');assert.equal(calls,1);
 });
 await test('mail MIME preserves exact recipient and escapes names',async()=>{
  const data={name:'<script>name</script>',memberId:'TEST',email:'single@example.invalid',token:'a'.repeat(43),expiresAt:new Date(Date.now()+86400000)};
  const raw=invitationMessage(data,{from:'info@miwa-happyhouse.com',origin:'https://aione.miwa-happyhouse.com'});
  assert.match(raw,/To: single@example.invalid\r\n/);assert.ok(!raw.includes('Bcc:'));
  const html=Buffer.from(raw.split('\r\n\r\n')[1],'base64').toString();assert.ok(html.includes('&lt;script&gt;'));assert.ok(html.includes('#invite='));
  assert.throws(()=>invitationMessage({...data,email:'a@b.com\r\nBcc: other@b.com'},{from:'info@miwa-happyhouse.com',origin:'https://aione.miwa-happyhouse.com'}));
  assert.equal(createInvitationMailer({credentials:'{}'}).ready,false);
 });
 await test('ERP platform role controls HTTP without deployment; revocation, disabled role, departed actor and stale snapshots deny sends',async()=>{
  const e=await f.add(),admin=await f.add(),app=express();app.use(express.json());
  app.use((req,res,next)=>{req.aioneIdentity={personId:req.get('test-person'),identitySource:req.get('test-source')};next();});
  app.use('/invites',createEmployeeInvitationsRouter(pool,{memberIds:[e.memberId],mailer}));
  server=app.listen(0,'127.0.0.1');await new Promise(r=>server.once('listening',r));const url='http://127.0.0.1:'+server.address().port+'/invites';
  const headers={'test-person':admin.memberId,'test-source':'canonical_database','content-type':'application/json'};
  const caps=async()=>(await (await fetch(url+'/capabilities',{headers})).json()).manageInvitations;
  const rejectSend=async()=>assert.equal((await fetch(url+'/send',{method:'POST',headers,body:JSON.stringify(body(e))})).status,403);
  assert.equal((await fetch(url)).status,403);assert.equal(await caps(),false);await rejectSend();
  admin.platformPermissions.manageInvitations=true;await f.sync();
  assert.equal((await fetch(url,{headers:{...headers,'test-source':'preview'}})).status,403);
  assert.equal(await caps(),true);assert.equal((await fetch(url,{headers})).status,200);
  // Grant and revoke use the same running router, no config change or session reset.
  const originalGrants=JSON.stringify((await pool.query("SELECT value FROM selection_workspace_config WHERE key='pool-grants'")).rows);
  const n=mails.length;
  assert.equal((await fetch(url+'/send',{method:'POST',headers,body:JSON.stringify(body(e))})).status,200);assert.equal(mails.length,n+1);
  admin.platformPermissions.manageInvitations=false;await f.sync();assert.equal(await caps(),false);await rejectSend();
  assert.equal(JSON.stringify((await pool.query("SELECT value FROM selection_workspace_config WHERE key='pool-grants'")).rows),originalGrants);
  admin.platformPermissions.manageInvitations=true;admin.status='Left';await f.sync();await rejectSend();
  admin.status='Active';admin.loginEnabled=false;await f.sync();await rejectSend();
  admin.loginEnabled=true;await f.sync();
  await pool.query("UPDATE selection_workspace_config SET value=jsonb_set(value,'{receivedAt}',to_jsonb('2000-01-01T00:00:00Z'::text)) WHERE key='erp-employees'");await rejectSend();
  await f.sync();await f.put('connector-health',{state:'failed',lastSuccessAt:new Date().toISOString()});await rejectSend();
  await f.sync();await pool.query("UPDATE selection_workspace_config SET value=value-'platformPermissionsSchemaVersion' WHERE key='erp-employees'");await rejectSend();
  assert.equal(mails.length,n+1);await f.sync();
 });

 await test('active employee scope discovers newly synced members without configuration and completes login',async()=>{
  const s=createEmployeeInvitationDelivery(pool,{allowActiveEmployees:true,mailer});
  const e=await f.add();e.loginEmailVerified=false;await f.sync();
  assert.ok((await s.list()).employees.some(x=>x.memberId===e.memberId));
  await s.send(body(e),'admin');
  const mail=mails.at(-1),auth=createEmployeeAuthService(pool,{allowActiveEmployees:true});
  const result=await auth.activate({token:mail.token,memberId:e.memberId,email:e.loginEmail,newPassword:'New actual scoped synthetic password!',address:randomUUID()});
  assert.equal((await auth.session(result.session.token)).identity.personId,e.memberId);
  assert.equal((await s.list()).employees.find(x=>x.memberId===e.memberId).accountOpened,true);
 });
 await test('all-active mode does not authorize absent, departed or login-disabled members',async()=>{
  const s=createEmployeeInvitationDelivery(pool,{allowActiveEmployees:true,mailer}),e=await f.add(),n=mails.length;
  await assert.rejects(s.send({memberId:'NOT-IN-ERP',requestId:randomUUID()},'admin'));
  e.status='Left';await f.sync();assert.ok(!(await s.list()).employees.some(x=>x.memberId===e.memberId));await assert.rejects(s.send(body(e),'admin'));
  e.status='Active';e.loginEnabled=false;await f.sync();await assert.rejects(s.send(body(e),'admin'));
  assert.equal(mails.length,n);
 });
 await test('Google-only successful login is already opened: invite cannot revoke sessions or change identity and grants',async()=>{
  const e=await f.add(),s=createEmployeeInvitationDelivery(pool,{allowActiveEmployees:true,mailer});
  await pool.query('INSERT INTO aione_auth_credentials(person_id,last_login_at) VALUES($1,now())',[e.memberId]);
  const take=async()=>JSON.stringify({people:(await pool.query('SELECT * FROM people WHERE id=$1',[e.memberId])).rows,credentials:(await pool.query('SELECT * FROM aione_auth_credentials WHERE person_id=$1',[e.memberId])).rows,identities:(await pool.query('SELECT * FROM external_identities WHERE person_id=$1',[e.memberId])).rows,grants:(await pool.query("SELECT value FROM selection_workspace_config WHERE key='pool-grants'")).rows[0].value[e.memberId]});
  const before=await take(),n=mails.length;
  assert.equal((await s.list()).employees.find(x=>x.memberId===e.memberId).accountOpened,true);
  await assert.rejects(s.send(body(e),'admin'),/已有凭证/);
  assert.equal(mails.length,n);assert.equal(await take(),before);
 });
 await test('old scoped invitation remains usable under ERP-active policy; duplicate email still rejected',async()=>{
  const e=await f.add();await make(e).send(body(e),'admin');const mail=mails.at(-1),auth=createEmployeeAuthService(pool,{allowActiveEmployees:true});
  assert.equal((await auth.activationInfo({token:mail.token,address:randomUUID()})).memberId,e.memberId);
  const other=await f.add();other.loginEmail=e.loginEmail;await f.sync();
  await assert.rejects(createEmployeeInvitationDelivery(pool,{allowActiveEmployees:true,mailer}).send(body(other),'admin'),/邮箱/);
 });
 console.log(JSON.stringify({passed:done.length,cases:done,scope:'isolated database and fake mail transport; no real invitations sent'},null,2));
}finally{if(server)await new Promise(r=>server.close(r));await pool.end();}
