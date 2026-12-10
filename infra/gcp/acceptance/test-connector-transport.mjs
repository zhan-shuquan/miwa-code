import assert from 'node:assert/strict';
import {createCandidateTransport,candidateOrigin} from './connector-transport.mjs';
let calls=[],clock=0,reject=false;
const api=createCandidateTransport({now:()=>clock,fetchImpl:async(url,options)=>{
  calls.push({url,options});
  assert.equal(options.redirect,'error');
  if(url.endsWith('/token'))return Response.json({access_token:'test-workload-identity'});
  if(url.includes('secretmanager.googleapis.com')){
    assert.ok(url.includes('/aione-selection-candidate-connector-token/'));
    return Response.json({payload:{data:Buffer.from('test-only-acceptance-credential-123456789').toString('base64')}});
  }
  if(url.includes('/identity?')){
    assert.equal(new URL(url).searchParams.get('audience'),candidateOrigin);
    return new Response('test.identity.jwt');
  }
  assert.ok(url.startsWith(candidateOrigin+'/api/v1/selection-candidate-connector/connector/'));
  assert.equal(options.headers.Authorization,'Bearer test.identity.jwt');
  assert.ok(options.headers['x-aione-connector-token'].startsWith('test-only'));
  return Response.json({ok:true},{status:reject?403:200});
}});
await assert.rejects(api('/production'),/Unexpected/);
await assert.rejects(api('/connector/../employees'),/Unexpected/);
assert.equal(calls.length,0);
await api('/connector/health',{});assert.equal(calls.length,4);
await api('/connector/health',{});assert.equal(calls.length,5);
clock=300001;await api('/connector/health',{});assert.equal(calls.length,9);
reject=true;await assert.rejects(api('/connector/health',{}),/403/);
reject=false;await api('/connector/health',{});assert.equal(calls.length,14);
console.log('PASS: candidate audience, secret scope, cache expiry, rejection and identity renewal');
