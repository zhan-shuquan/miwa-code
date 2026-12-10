import assert from 'node:assert/strict';
import express from 'express';
import {employeeAuthOrigins, FORMAL_ORIGIN} from '../src/auth/trusted-origins.js';
import {createEmployeeAuthHttp} from '../src/http/employee-auth.js';
import {hashPassword} from '../src/auth/password-credentials.js';
import {activationFixture} from './activation-test-fixture.mjs';

const candidate='https://candidate.example.invalid';
assert.deepEqual(employeeAuthOrigins(),[FORMAL_ORIGIN]);
assert.deepEqual(employeeAuthOrigins(candidate+','+candidate),[FORMAL_ORIGIN,candidate]);
for(const value of ['*','null','http://candidate.example.invalid','https://*.example.invalid','https://candidate.example.invalid/','https://candidate.example.invalid/path','https://user:pass@candidate.example.invalid','https://candidate.example.invalid?x=1'])
  assert.throws(()=>employeeAuthOrigins(value));
const fixture=await activationFixture({schema:'test_origin_'+crypto.randomUUID().replaceAll('-','')});
let server;
try {
  const employee=await fixture.add();
  const password='Isolated origin regression only!2026';
  await fixture.pool.query('INSERT INTO aione_auth_credentials(person_id,password_hash,must_change,activated_at) VALUES($1,$2,false,now())',[employee.memberId,await hashPassword(password)]);
  const auth=createEmployeeAuthHttp(fixture.pool,{origins:employeeAuthOrigins(candidate)});
  const app=express();app.use(express.json());app.use('/api/v1/auth',auth.router);
  app.post('/api/protected',auth.authenticate,(_req,res)=>res.json({ok:true}));
  server=app.listen(0,'127.0.0.1');await new Promise(r=>server.once('listening',r));
  const base='http://127.0.0.1:'+server.address().port;
  const request=(path,origin,marker=true,cookie='')=>fetch(base+path,{method:'POST',headers:{'content-type':'application/json',...(origin?{origin}:{}),...(marker?{'x-aione-request':'1'}:{}),...(cookie?{cookie}:{})},'body':JSON.stringify({account:employee.memberId,password})});
  for(const origin of [FORMAL_ORIGIN,candidate]){
    const login=await request('/api/v1/auth/login',origin);assert.equal(login.status,200,await login.text());
    const header=login.headers.get('set-cookie');assert.match(header,/^__Host-aione-session=/);assert.match(header,/HttpOnly; Secure; SameSite=Lax/);assert(!/Domain=/i.test(header));
    const cookie=header.split(';')[0];
    assert.equal((await fetch(base+'/api/v1/auth/session',{headers:{cookie}})).status,200);
    assert.equal((await request('/api/protected',origin,true,cookie)).status,200);
    assert.equal((await request('/api/protected','https://evil.example',true,cookie)).status,403);
    assert.equal((await request('/api/protected',origin,false,cookie)).status,403);
    assert.equal((await request('/api/v1/auth/logout',origin,true,cookie)).status,200);
    assert.equal((await fetch(base+'/api/v1/auth/session',{headers:{cookie}})).status,401);
  }
  for(const origin of [undefined,'null','https://evil.example',candidate+'.evil.example','https://other.vercel.app'])
    assert.equal((await request('/api/v1/auth/login',origin)).status,403);
  assert.equal((await request('/api/v1/auth/login',candidate,false)).status,403);
  console.log(JSON.stringify({passed:true,checks:['exact HTTPS configuration rejects wildcard and malformed origins','formal and candidate real database login/session/logout','secure host-only cookies preserved','protected mutations retain origin and request marker checks','unlisted or missing origin denied'],environment:'isolated local PostgreSQL; no existing accounts changed'}));
} finally {if(server)await new Promise(r=>server.close(r));await fixture.pool.end();}
