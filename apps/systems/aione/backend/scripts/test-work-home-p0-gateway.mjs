import assert from 'node:assert/strict';
import {randomBytes,randomUUID} from 'node:crypto';
import {createGateway} from './work-home-p0-gateway.mjs';
import {workHomeFixture} from './work-home-p0-fixture.mjs';
const fixture=await workHomeFixture(),accounts=['86000','86001'].map(personId=>({personId,ticket:randomBytes(32).toString('base64url')}));
let origin='';const gateway=await createGateway({upstream:fixture.base,accounts,expiresAt:Date.now()+60000,originProvider:()=>[origin]});origin=gateway.base;
let checks=0;
async function request(path,{cookie,body,method,headers={},status=200}={}){const r=await fetch(origin+path,{method:method||(body?'POST':'GET'),redirect:'manual',headers:{origin,'content-type':'application/json',...(cookie?{cookie}:{}),...headers},...(body?{body:JSON.stringify(body)}:{})});assert.equal(r.status,status,await r.clone().text());checks++;return r;}
try{
  await request('/api/v1/work-home',{status:401});
  await request('/api/v1/work-home',{headers:{'x-test-person':'86000'},status:401});
  await request('/__gate/login',{body:{ticket:'invalid'},status:401});
  await request('/__gate/login',{body:{ticket:accounts[0].ticket},headers:{origin:'https://other.invalid'},status:403});
  const cookies=[];for(const a of accounts){const r=await request('/__gate/login',{body:{ticket:a.ticket}});assert(r.headers.get('set-cookie').includes('HttpOnly'));cookies.push(r.headers.get('set-cookie').split(';')[0]);}
  const session=await (await request('/api/v1/auth/session',{cookie:cookies[0],headers:{'x-test-person':'86001'}})).json();assert.equal(session.identity.personId,'86000');assert.equal(session.identity.canonicalIdentitySource,'isolated_test');
  const result=await (await request('/api/v1/work-home',{cookie:cookies[0],body:{content:'【隔离验收】绑定身份工作',requestId:randomUUID()},headers:{'x-test-person':'86001'},status:201})).json();
  assert.equal(result.workItem.ownerPersonId,'86000');const id=result.workItem.id;
  await request('/api/v1/work-home/'+id+'/execution',{cookie:cookies[1],headers:{'x-test-person':'86000'},status:403});
  await request('/api/v1/work-items/'+id,{cookie:cookies[1],status:403});
  await request('/api/v1/work-home/'+id+'/start',{cookie:cookies[0],body:{requestId:randomUUID(),recordVersion:1},headers:{origin:''},status:403});
  await request('/api/v1/ai-secretary/chat',{cookie:cookies[0],body:{},status:403});
  await request('/api/v1/selections',{cookie:cookies[0],status:403});
  await request('/api/v1/rakuten/publish',{cookie:cookies[0],body:{},status:403});
  await request('/api/v1/work-home',{cookie:'aione_p0_session=invalid',status:401});
  await request('/api/v1/work-home',{cookie:cookies[0],method:'DELETE',status:405});
  console.log(JSON.stringify({passed:true,checks,identitySpoofing:'denied',csrf:'denied',productionRoutes:'denied',database:'isolated'}));
}finally{await gateway.close();await fixture.close();}
