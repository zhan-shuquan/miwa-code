// Run with node --experimental-vm-modules. Executes the real bridge handler;
// only external identity exchange and HTTP transports are synthetic.
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {Readable,Writable} from 'node:stream';
import {pipeline} from 'node:stream/promises';
import vm from 'node:vm';
import {timingSafeEqual} from 'node:crypto';
const bridgeSource=await readFile(new URL('../../api/aione-bridge.js',import.meta.url),'utf8');
const boundarySource=await readFile(new URL('../../api/selection-deployment-boundary.js',import.meta.url),'utf8');
async function execute(deployment,path,upstreamStatus=200,request={}){
  const calls=[];let upstreamEnded=false,forwardedBeforeEnd=false;
  const token='test.'+Buffer.from(JSON.stringify({iss:'https://oidc.vercel.com',exp:Math.floor(Date.now()/1000)+600})).toString('base64url')+'.test';
  const context=vm.createContext({Buffer,URL,Headers,Readable,console:{warn(){},error(){}},process:{env:{VERCEL_ENV:deployment,VERCEL_GIT_COMMIT_REF:request.branch||'',GCP_PROJECT_NUMBER:'test',GCP_SERVICE_ACCOUNT_EMAIL:'test@example.invalid',GCP_WORKLOAD_IDENTITY_POOL_ID:'test',GCP_WORKLOAD_IDENTITY_POOL_PROVIDER_ID:'test',AIONE_SELECTION_CANDIDATE_BACKEND_URL:'https://aione-acceptance-api-jjlnxogxta-an.a.run.app',...request.env}},fetch:async(url,options)=>{
    calls.push({url,options});
    if(String(url).startsWith('https://sts.googleapis.com/'))return Response.json({access_token:'synthetic'});
    if(String(url).startsWith('https://iamcredentials.googleapis.com/'))return Response.json({token});
    if(request.stream)return new Response(new ReadableStream({start(controller){
      controller.enqueue(new TextEncoder().encode('event: ready\ndata: {}\n\n'));
      setTimeout(()=>{controller.enqueue(new TextEncoder().encode('event: invalidate\ndata: {}\n\n'));upstreamEnded=true;controller.close();},50);
    }}),{headers:{'content-type':'text/event-stream'}});
    return Response.json(upstreamStatus===200?{mode:'production',apiBase:'/api/v1/selection-workspace',isolated:false,allowFinalization:true}:{error:'upstream_auth_or_config_error'},{status:upstreamStatus,headers:request.isolation?{'x-aione-isolation':request.isolation,'x-aione-revision':'synthetic-revision'}:{}});
  }});
  const realtimeBoundary=new vm.SourceTextModule(await readFile(new URL('../../api/realtime-acceptance-boundary.js',import.meta.url),'utf8'),{context});
  const bridge=new vm.SourceTextModule(bridgeSource,{context});
  const boundary=new vm.SourceTextModule(boundarySource,{context});
  const workBoundary=new vm.SourceTextModule(await readFile(new URL('../../api/work-home-preview-boundary.js',import.meta.url),'utf8'),{context});
  await bridge.link(async name=>{
    if(name==='./selection-deployment-boundary.js')return boundary;
    if(name==='./work-home-preview-boundary.js')return workBoundary;
    if(name==='./work-home-release-target.js')return new vm.SourceTextModule(await readFile(new URL('../../api/work-home-release-target.js',import.meta.url),'utf8'),{context});
    if(name==='./work-candidate-access.js')return new vm.SourceTextModule(await readFile(new URL('../../api/work-candidate-access.js',import.meta.url),'utf8'),{context});
    if(name==='node:crypto')return new vm.SyntheticModule(['timingSafeEqual'],function(){this.setExport('timingSafeEqual',timingSafeEqual);},{context});
    if(name==='./realtime-acceptance-boundary.js')return realtimeBoundary;
    if(name==='node:stream/promises')return new vm.SyntheticModule(['pipeline'],function(){this.setExport('pipeline',pipeline);},{context});
    if(name==='node:stream')return new vm.SyntheticModule(['Readable'],function(){this.setExport('Readable',Readable);},{context});
    if(name==='@vercel/oidc')return new vm.SyntheticModule(['getVercelOidcToken'],function(){this.setExport('getVercelOidcToken',async()=>token);},{context});
    throw Error('Unexpected import '+name);
  });
  await bridge.evaluate();
  const chunks=[],headers={};let flushed=false,firstWrite=0;const started=performance.now();
  const response=new Writable({write(chunk,_encoding,callback){if(!firstWrite){firstWrite=performance.now()-started;forwardedBeforeEnd=!upstreamEnded;}chunks.push(Buffer.from(chunk));callback();}});
  response.flushHeaders=()=>{flushed=true;};
  response.setHeader=(key,value)=>{headers[key]=value;};
  const finished=new Promise((resolve,reject)=>{response.on('finish',resolve);response.on('error',reject);});
  await bridge.namespace.default({url:'/?__aione_path='+encodeURIComponent(path),method:request.method||'GET',body:request.body,headers:{'x-aione-deployment-scope':'production',...request.headers}},response);
  await finished;
  return {status:response.statusCode,body:request.stream?Buffer.concat(chunks).toString():JSON.parse(Buffer.concat(chunks).toString()),calls,headers,flushed,firstWrite,forwardedBeforeEnd};
}
const preview=await execute('preview','v1/selection-runtime');
const workToken='synthetic-candidate-only-'.repeat(3),workSha='a'.repeat(40);
const workEnv={AIONE_WORK_CANDIDATE:'true',AIONE_RELEASE_CANDIDATE_SHA:workSha,VERCEL_GIT_COMMIT_SHA:workSha,AIONE_CANDIDATE_ACCESS_TOKEN:workToken,AIONE_CANDIDATE_ACCESS_EXPIRES:new Date(Date.now()+3600000).toISOString()};
const workRequest={env:workEnv,headers:{authorization:'Basic '+Buffer.from('candidate:'+workToken).toString('base64')},isolation:'work-candidate-v1'};
const deniedWork=await execute('production','v1/work-home',200,{env:workEnv});assert.equal(deniedWork.status,401);assert.equal(deniedWork.calls.length,0);
assert.equal(deniedWork.headers['www-authenticate'],'Basic realm="AIONE candidate", charset="UTF-8"');
for(const authorization of ['', 'Basic wrong', 'Bearer synthetic-legacy-token']) {
 const r=await execute('production','v1/auth/session',200,{env:workEnv,headers:{authorization}});
 assert.equal(r.status,401);assert.equal(r.calls.length,0);
 assert.equal(r.headers['www-authenticate'],deniedWork.headers['www-authenticate']);
 assert.equal(r.headers['cache-control'],'no-store');
}
const expiredWork=await execute('production','v1/auth/session',200,{...workRequest,env:{...workEnv,AIONE_CANDIDATE_ACCESS_EXPIRES:'2020-01-01'}});
assert.equal(expiredWork.status,503);assert.equal(expiredWork.calls.length,0);assert.equal(expiredWork.headers['www-authenticate'],undefined);
const isolatedWork=await execute('production','v1/work-home',200,workRequest);assert.equal(isolatedWork.status,200);
assert.equal(isolatedWork.headers['www-authenticate'],undefined);
assert.match(isolatedWork.calls.at(-1).url,/candidate-aaaaaaaaaaaa---aione-work-candidate/);
assert.equal(isolatedWork.calls.at(-1).options.headers.get('authorization'),null);
assert.equal(isolatedWork.calls.at(-1).options.headers.get('x-aione-work-candidate-access'),workToken);
assert.equal(JSON.parse(isolatedWork.calls[1].options.body).audience,'https://aione-work-candidate-jjlnxogxta-an.a.run.app');
assert.equal((await execute('production','v1/work-home',200,{...workRequest,isolation:''})).status,502);
assert.equal((await execute('production','v1/selection-candidate/mode',200,workRequest)).status,403);
console.log('PASS candidate bridge: gate before transport, dedicated audience/target, no credential passthrough, isolation marker required, alternate upstream denied');
assert.equal(preview.status,200);assert.equal(preview.body.mode,'candidate');assert.equal(preview.body.isolated,true);assert.equal(preview.headers['cache-control'],'no-store');
assert.equal(preview.calls.at(-1).url,'https://aione-acceptance-api-jjlnxogxta-an.a.run.app/api/v1/selection-candidate/mode');
for(const status of [401,403,503]){const r=await execute('preview','v1/selection-runtime',status);assert.equal(r.status,status);assert.equal(r.body.error,'upstream_auth_or_config_error');}
const forbidden=await execute('preview','v1/selection%2dworkspace/records');assert.equal(forbidden.status,403);assert.equal(forbidden.calls.length,0);
const production=await execute('production','v1/selection-runtime');assert.equal(production.body.mode,'production');assert.equal(production.body.allowFinalization,true);
assert.equal(production.calls.at(-1).url,'https://aione-backend-current-jjlnxogxta-an.a.run.app/api/v1/selection-runtime');
console.log('PASS real bridge transport: preview cannot inherit production mode or bypass via headers/encoded paths; upstream auth errors and production runtime preserved');

for(const path of ['v1/work-home','v1/work-home/a/plan','v1/work%2dhome/a/evidence','v1/WORK-HOME/a/complete','v1//work-items/a']){
 const denied=await execute('preview',path,200,{method:'POST',body:{summary:'isolated test'}});
 assert.equal(denied.status,409);assert.equal(denied.calls.length,0);
 const allowed=await execute('production',path,200,{method:'POST',body:{summary:'isolated test'}});
 assert.equal(allowed.status,200);assert(allowed.calls.at(-1).url.includes('aione-backend-current'));
}
console.log('PASS real bridge: work preview mutations rejected before token exchange or production transport; production preserved');

const key='discovery-request-257';
for(const path of ['v1/discovery/workspace/sources','v1/discovery/workspace/sources/record/command']){
 const r=await execute('production',path,200,{method:'POST',headers:{'content-type':'application/json','idempotency-key':key,'x-aione-request':'1',origin:'https://aione.miwa-happyhouse.com',cookie:'unrelated=private; __Host-aione-session=synthetic-session','x-aione-client-address':'spoofed'},body:path.endsWith('/command')?{action:'claim'}:{text:'https://detail.1688.com/offer/41090405891.html'}});
 const sent=r.calls.at(-1).options;
 assert.equal(sent.method,'POST');assert.equal(sent.headers.get('idempotency-key'),key);
 assert.equal(sent.headers.get('x-aione-request'),'1');assert.equal(sent.headers.get('origin'),'https://aione.miwa-happyhouse.com');
 assert.equal(sent.headers.get('cookie'),'__Host-aione-session=synthetic-session');assert.equal(sent.headers.get('x-aione-client-address'),'unknown');
 assert.deepEqual(JSON.parse(sent.body),path.endsWith('/command')?{action:'claim'}:{text:'https://detail.1688.com/offer/41090405891.html'});
}
console.log('PASS discovery POST through real bridge: idempotency key, body, session and origin preserved; unrelated cookies and spoofed address excluded');

const stream=await execute('production','v1/discovery/workspace/events',200,{stream:true});
assert.equal(stream.flushed,true);assert.equal(stream.headers['cache-control'],'no-store, no-transform');
assert(stream.body.includes('event: ready'));assert(stream.body.includes('event: invalidate'));
assert(stream.forwardedBeforeEnd,'Bridge buffered the stream instead of forwarding its first chunk');
console.log('PASS SSE headers flushed, first chunk streamed before completion, handler awaits final chunk');

for(const branch of ['fix/discovery-realtime-claim','fix/discovery-sse-origin']){
for(const path of ['v1/auth/session','v1/discovery/workspace/sources','v1/discovery/workspace/events','v1/discovery/workspace/sources/record/command']){
 const r=await execute('preview',path,200,{branch,isolation:'test_realtime_pr262'});
 assert.equal(r.status,200);assert.equal(r.headers['x-aione-isolation'],'test_realtime_pr262');
 assert.equal(r.calls.at(-1).url,'https://realtime262---aione-acceptance-api-jjlnxogxta-an.a.run.app/api/realtime-acceptance/api/'+path);
 assert(!r.calls.some(c=>c.url.includes('aione-backend-current')));
}
for(const path of ['v1/auth/login','v1/selection-runtime','v1/selection-candidate/records','v1/employee-auth-admin','v1/discovery%2fworkspace/sources','v1/discovery/workspace/sources/a%2fb/command','product-opportunities']){
 const r=await execute('preview',path,200,{branch});assert.equal(r.status,403,path);assert.equal(r.calls.length,0,path);
}
const badMarker=await execute('preview','v1/auth/session',200,{branch});assert.equal(badMarker.status,502);assert(!badMarker.calls.some(c=>c.url.includes('aione-backend-current')));
const productionBranch=await execute('production','v1/auth/session',200,{branch});assert(productionBranch.calls.at(-1).url.includes('aione-backend-current'));
console.log('PASS realtime Preview routes only to isolated tagged revision; non-scope APIs and missing isolation marker fail closed; production unchanged');
}
