import assert from 'node:assert/strict';
import express from 'express';
import {readFile} from 'node:fs/promises';
import {randomUUID} from 'node:crypto';
import {activationFixture} from './activation-test-fixture.mjs';
import {createEmployeeAuthService} from '../src/auth/employee-auth-service.js';
import {createEmployeeAuthHttp} from '../src/http/employee-auth.js';
import {createEmployeeAuthAdminRouter} from '../src/routes/employee-auth-admin.js';
import {createEmployeeMaster} from '../src/services/employee-master.js';
import {installRequestBodyParsers} from '../src/http/request-body.js';
const f=await activationFixture(),{pool}=f,s=createEmployeeAuthService(pool);
const password='Synthetic employee chooses this password!';
const cases=[];
const issue=e=>s.issueActivation({personId:e.memberId,email:e.loginEmail,actor:'isolated-hr',requestId:randomUUID()});
const complete=(e,i,extra={})=>s.activate({token:i.token,memberId:e.memberId,email:e.loginEmail,newPassword:password,address:randomUUID(),...extra});
async function test(name,fn){await fn();cases.push(name);}
let server;
try{
  await test('deployed activation page forbids framing and caching',async()=>{
    const config=JSON.parse(await readFile(new URL('../../vercel.json',import.meta.url),'utf8'));
    for(const path of ['/employee-activation.html','/employee-activation','/employee-activation.html/']){
      const headers=config.routes.find(route=>route.headers && new RegExp('^'+route.src+'$').test(path))?.headers;
      assert.equal(headers?.['X-Frame-Options'],'DENY');
      assert.equal(headers?.['Content-Security-Policy'],"frame-ancestors 'none'");
      assert.equal(headers?.['Cache-Control'],'no-store');
    }
  });
  await test('first activation reuses identity and credentials without permissions or automatic session',async()=>{
    const e=await f.add(),i=await issue(e),before=(await pool.query('SELECT count(*)::int n FROM people')).rows[0].n;
    assert.equal((await s.activationInfo({token:i.token,address:'info-test'})).memberId,e.memberId);
    await complete(e,i);
    assert.equal((await pool.query('SELECT count(*)::int n FROM people')).rows[0].n,before);
    assert.equal((await pool.query('SELECT count(*)::int n FROM aione_auth_credentials WHERE person_id=$1',[e.memberId])).rows[0].n,1);
    assert.equal((await pool.query('SELECT count(*)::int n FROM aione_auth_sessions WHERE person_id=$1',[e.memberId])).rows[0].n,0);
    const login=await s.login({account:e.memberId,password,address:'success-login'});assert.equal(login.purpose,'business');
    const grants=(await pool.query("SELECT value FROM selection_workspace_config WHERE key='pool-grants'")).rows[0].value[e.memberId];assert.ok(Object.values(grants).every(v=>v===false));
    const master=createEmployeeMaster({pool,config:async key=>(await pool.query('SELECT value FROM selection_workspace_config WHERE key=$1',[key])).rows[0]?.value});
    await assert.rejects(master.requireActive({aioneIdentity:login.identity}),/业务权限/);
    await assert.rejects(complete(e,i));await assert.rejects(issue(e));
    const binding='isolated-google-'+randomUUID();await pool.query("INSERT INTO external_identities(id,provider,subject,person_id,status) VALUES($1,'google',$1,$2,'active')",[binding,e.memberId]);
    assert.equal((await s.googleLogin({subject:binding,issuedAt:Date.now()/1000+1})).identity.personId,e.memberId);
  });
  await test('expiry and reissue invalidate old token; retry request does not create duplicate',async()=>{
    const e=await f.add(),a=await issue(e);await pool.query("UPDATE aione_activation_invitations SET expires_at=now()-interval '1 second' WHERE id=$1",[a.id]);await assert.rejects(complete(e,a));
    const request={personId:e.memberId,email:e.loginEmail,actor:'isolated-hr',requestId:randomUUID()};const b=await s.issueActivation(request),retry=await s.issueActivation(request);assert.equal(retry.id,b.id);assert.equal(retry.token,undefined);
    const c=await issue(e);await assert.rejects(complete(e,b));await complete(e,c);
  });
  await test('explicit revocation rejects valid token',async()=>{const e=await f.add(),i=await issue(e);await s.revokeActivation({personId:e.memberId,id:i.id,actor:'isolated-hr'});await assert.rejects(complete(e,i));});
  await test('unverified issuance and weak passwords rejected without consuming invitation',async()=>{
    const e=await f.add();e.loginEmailVerified=false;await f.sync();await assert.rejects(issue(e));e.loginEmailVerified=true;await f.sync();
    const i=await issue(e);await assert.rejects(complete(e,i,{newPassword:'short'}));
    const old=e.loginEmail;e.loginEmail='changed@example.invalid';await f.sync();await assert.rejects(complete(e,i));e.loginEmail=old;await f.sync();await complete(e,i);
  });
  await test('employee and email mismatch do not consume invite',async()=>{const e=await f.add(),i=await issue(e);await assert.rejects(complete(e,i,{memberId:'86009'}));await assert.rejects(complete(e,i,{email:'other@example.invalid'}));await complete(e,i);});
  await test('changed binding, unverified email and stale permission sync fail closed',async()=>{
    const e=await f.add(),i=await issue(e),old=e.employeeId;e.employeeId='other-record';await f.sync();await assert.rejects(complete(e,i));e.employeeId=old;e.loginEmailVerified=false;await f.sync();await assert.rejects(complete(e,i));e.loginEmailVerified=true;await f.sync();
    await f.put('pool-grants',{});await assert.rejects(complete(e,i));await f.sync();
    await f.put('connector-health',{state:'failed',lastSuccessAt:new Date().toISOString()});await assert.rejects(complete(e,i));await f.sync();
    const snap=(await pool.query("SELECT value FROM selection_workspace_config WHERE key='erp-employees'")).rows[0].value;snap.receivedAt='2000-01-01';await f.put('erp-employees',snap);await assert.rejects(complete(e,i));await f.sync();await complete(e,i);
  });
  await test('disabled and departed employees cannot activate; revoked epoch stays invalid',async()=>{
    const e=await f.add(),i=await issue(e);e.loginEnabled=false;await f.sync();await assert.rejects(complete(e,i));e.loginEnabled=true;e.status='Left';await f.sync();await assert.rejects(complete(e,i));e.status='Active';await f.sync();await s.revokeAll({personId:e.memberId,actor:'isolated-admin'});await assert.rejects(complete(e,i));
  });
  await test('concurrent token consumption succeeds exactly once',async()=>{const e=await f.add(),i=await issue(e);const results=await Promise.allSettled([complete(e,i),complete(e,i)]);assert.equal(results.filter(r=>r.status==='fulfilled').length,1);});
  await test('failed transaction leaves invite retryable, never a partially set password',async()=>{
    const e=await f.add(),i=await issue(e);
    const broken={query:pool.query.bind(pool),connect:async()=>{const c=await pool.connect();return {release:()=>c.release(),query:(sql,args)=>{if(sql.startsWith('UPDATE aione_activation_invitations SET used_at'))throw Error('isolated injected transaction failure');return c.query(sql,args);}};}};
    await assert.rejects(createEmployeeAuthService(broken).activate({token:i.token,memberId:e.memberId,email:e.loginEmail,newPassword:password,address:'recovery'}));
    assert.equal((await pool.query('SELECT password_hash FROM aione_auth_credentials WHERE person_id=$1',[e.memberId])).rows[0].password_hash,null);await complete(e,i);
  });
  await test('HTTP origin, administrator boundary, disabled feature, request size and success',async()=>{
    const e=await f.add(),origin='https://activation.example.invalid',adminToken='isolated-activation-management-token-000000';
    const app=express();installRequestBodyParsers(app);
    app.post('/asset-parser-regression',(req,res)=>res.json({length:req.body.data.length}));
    app.use('/api/v1/auth',createEmployeeAuthHttp(pool,{origins:[origin],activationEnabled:true}).router);
    app.use('/off',createEmployeeAuthHttp(pool,{origins:[origin]}).router);
    app.use('/api/v1/employee-auth-admin',createEmployeeAuthAdminRouter(pool,{managementToken:adminToken,activationEnabled:true}));
    app.use((err,_req,res,_next)=>res.status(err.status||500).json({message:'Rejected request'}));
    server=app.listen(0,'127.0.0.1');await new Promise(r=>server.once('listening',r));const url='http://127.0.0.1:'+server.address().port;
    const post=(path,body,headers={})=>fetch(url+path,{method:'POST',headers:{'content-type':'application/json',origin,'x-aione-request':'1',...headers},body:JSON.stringify(body)});
    const request={personId:e.memberId,email:e.loginEmail,actor:'isolated-hr',requestId:randomUUID()};
    assert.equal((await post('/api/v1/employee-auth-admin/activation/issue',request)).status,403);
    const issued=await post('/api/v1/employee-auth-admin/activation/issue',request,{'x-aione-connector-token':adminToken});assert.equal(issued.status,200);assert.equal(issued.headers.get('cache-control'),'no-store');const i=await issued.json();
    assert.equal((await post('/api/v1/auth/activation/info',{token:i.token},{origin:'https://evil.invalid'})).status,403);
    assert.equal((await post('/off/activation/info',{token:i.token})).status,404);
    assert.equal((await post('/api/v1/auth/activation/info',{token:'x'.repeat(10000)})).status,413);
    assert.equal((await post('/api/v1/employee-auth-admin/activation/issue',{data:'x'.repeat(10000)},{'x-aione-connector-token':adminToken})).status,413);
    assert.equal((await post('/asset-parser-regression',{data:'x'.repeat(10000)})).status,200);
    assert.equal((await post('/api/v1/auth/activation/info',{token:i.token})).status,200);
    const done=await post('/api/v1/auth/activation/complete',{token:i.token,memberId:e.memberId,email:e.loginEmail,newPassword:password});assert.equal(done.status,200);assert.equal(done.headers.get('set-cookie'),null);
    assert.equal((await post('/api/v1/auth/activation/complete',{token:i.token,memberId:e.memberId,email:e.loginEmail,newPassword:password})).status,403);
    await new Promise(r=>server.close(r));server=null;
  });
  await test('audit and persisted invitations exclude plaintext passwords and bearer tokens',async()=>{
    const e=await f.add(),i=await issue(e);await complete(e,i);
    const audit=JSON.stringify((await pool.query('SELECT * FROM aione_auth_audit')).rows);const invites=JSON.stringify((await pool.query('SELECT * FROM aione_activation_invitations')).rows);
    assert.ok(!audit.includes(password)&&!audit.includes(i.token)&&!invites.includes(i.token)&&!invites.includes(password));
  });
  await test('invitation lookup rate limit and conflicting identity projection fail closed',async()=>{
    const e=await f.add(),i=await issue(e);
    for(let n=0;n<8;n++)await s.activationInfo({token:i.token,address:'rate-'+n});
    await assert.rejects(s.activationInfo({token:i.token,address:'rate-9'}),err=>err.status===429);
    await pool.query("UPDATE people SET metadata='{}'::jsonb WHERE id=$1",[e.memberId]);
    await assert.rejects(complete(e,i));
  });
  console.log(JSON.stringify({passed:cases.length,cases,scope:'Isolated PostgreSQL only. No production employees or live Google accounts.'},null,2));
}finally{if(server)await new Promise(r=>server.close(r));await pool.end();}
