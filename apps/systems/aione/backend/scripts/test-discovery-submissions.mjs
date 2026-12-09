import assert from 'node:assert/strict';
import {activationFixture} from './activation-test-fixture.mjs';
import {createEmployeeAuthHttp,SESSION_COOKIE} from '../src/http/employee-auth.js';
import {createEmployeeDeviceGateway} from '../src/http/employee-device-gateway.js';
import express from 'express';
import {once} from 'node:events';
const f=await activationFixture(),pool=f.pool;let server;
try {
  await pool.query('CREATE TABLE IF NOT EXISTS discovery_records(id TEXT PRIMARY KEY,body TEXT NOT NULL)');
  await pool.query('CREATE TABLE IF NOT EXISTS discovery_submissions(id TEXT PRIMARY KEY,record_id TEXT NOT NULL,actor TEXT NOT NULL,created_at TEXT NOT NULL,body TEXT NOT NULL)');
  const a=await f.add(),b=await f.add(),auth=createEmployeeAuthHttp(pool,{allowActiveEmployees:true});
  async function login(id){const temporary='Read-temporary-2026!',password='Read-final-password-2026!';await auth.service.resetPassword({personId:id,temporaryPassword:temporary,actor:'isolated-test'});const s=await auth.service.login({account:id,password:temporary,address:id});await auth.service.changePassword(s.token,{currentPassword:temporary,newPassword:password});return auth.service.login({account:id,password,address:id});}
  const sa=await login(a.memberId),sb=await login(b.memberId);
  const record='TEST-'+crypto.randomUUID();
  await pool.query('INSERT INTO discovery_records(id,body) VALUES($1,$2)',[record,'{}']);
  for(let i=0;i<31;i++)await pool.query('INSERT INTO discovery_submissions VALUES($1,$2,$3,$4,$5)',[record+'-'+i,record,a.memberId,new Date(Date.now()+i).toISOString(),JSON.stringify({rawText:'商品 '+i,rawUrl:'https://example.com/product'})]);
  const app=express();app.use(createEmployeeDeviceGateway(pool,auth.service,{origin:'https://aione.miwa-happyhouse.com'}));
  server=app.listen(0,'127.0.0.1');await once(server,'listening');
  const url='http://127.0.0.1:'+server.address().port+'/api/v1/discovery/submissions';
  const get=async(token,query='')=>fetch(url+query,{headers:token?{cookie:SESSION_COOKIE+'='+token}:{}});
  assert.equal((await get()).status,401);
  const response=await get(sa.token);assert.equal(response.headers.get('cache-control'),'no-store');
  const first=await response.json();assert.equal(first.identity.personId,a.memberId);assert.equal(first.total,31);assert.equal(first.items.length,30);assert.equal(first.items[0].text,'商品 30');
  assert(first.items.every(x=>x.recordId===record));assert(!JSON.stringify(first).includes('token'));
  const second=await(await get(sa.token,'?page=2')).json();assert.equal(second.items.length,1);assert.equal(second.items[0].text,'商品 0');
  assert.equal((await(await get(sb.token)).json()).items.length,0);
  assert.equal((await get(sb.token,'?actor='+a.memberId)).status,400);
  assert.equal((await get(sa.token,'?page=-1')).status,400);
  assert.equal((await get(sa.token,'?page=1&page=2')).status,400);
  await auth.service.logout(sa.token);assert.equal((await get(sa.token)).status,401);
  console.log('PASS: anonymous denial, owned SQL rows, other account empty, owner injection denied, pagination, order, repeated record IDs, no-store, logout rejection');
} finally {if(server){server.closeAllConnections();await new Promise(resolve=>server.close(resolve));}await pool.end();}
