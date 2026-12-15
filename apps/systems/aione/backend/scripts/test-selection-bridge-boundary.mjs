// Run with node --experimental-vm-modules. Executes the real bridge handler;
// only external identity exchange and HTTP transports are synthetic.
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {Readable,Writable} from 'node:stream';
import vm from 'node:vm';
const bridgeSource=await readFile(new URL('../../api/aione-bridge.js',import.meta.url),'utf8');
const boundarySource=await readFile(new URL('../../api/selection-deployment-boundary.js',import.meta.url),'utf8');
async function execute(deployment,path,upstreamStatus=200,request={}){
  const calls=[];
  const token='test.'+Buffer.from(JSON.stringify({iss:'https://oidc.vercel.com',exp:Math.floor(Date.now()/1000)+600})).toString('base64url')+'.test';
  const context=vm.createContext({Buffer,URL,Headers,Readable,console:{warn(){},error(){}},process:{env:{VERCEL_ENV:deployment,GCP_PROJECT_NUMBER:'test',GCP_SERVICE_ACCOUNT_EMAIL:'test@example.invalid',GCP_WORKLOAD_IDENTITY_POOL_ID:'test',GCP_WORKLOAD_IDENTITY_POOL_PROVIDER_ID:'test',AIONE_SELECTION_CANDIDATE_BACKEND_URL:'https://aione-acceptance-api-jjlnxogxta-an.a.run.app'}},fetch:async(url,options)=>{
    calls.push({url,options});
    if(String(url).startsWith('https://sts.googleapis.com/'))return Response.json({access_token:'synthetic'});
    if(String(url).startsWith('https://iamcredentials.googleapis.com/'))return Response.json({token});
    return Response.json(upstreamStatus===200?{mode:'production',apiBase:'/api/v1/selection-workspace',isolated:false,allowFinalization:true}:{error:'upstream_auth_or_config_error'},{status:upstreamStatus});
  }});
  const bridge=new vm.SourceTextModule(bridgeSource,{context});
  const boundary=new vm.SourceTextModule(boundarySource,{context});
  await bridge.link(async name=>{
    if(name==='./selection-deployment-boundary.js')return boundary;
    if(name==='node:stream')return new vm.SyntheticModule(['Readable'],function(){this.setExport('Readable',Readable);},{context});
    if(name==='@vercel/oidc')return new vm.SyntheticModule(['getVercelOidcToken'],function(){this.setExport('getVercelOidcToken',async()=>token);},{context});
    throw Error('Unexpected import '+name);
  });
  await bridge.evaluate();
  const chunks=[],headers={};
  const response=new Writable({write(chunk,_encoding,callback){chunks.push(Buffer.from(chunk));callback();}});
  response.setHeader=(key,value)=>{headers[key]=value;};
  const finished=new Promise((resolve,reject)=>{response.on('finish',resolve);response.on('error',reject);});
  await bridge.namespace.default({url:'/?__aione_path='+encodeURIComponent(path),method:request.method||'GET',body:request.body,headers:{'x-aione-deployment-scope':'production',...request.headers}},response);
  await finished;
  return {status:response.statusCode,body:JSON.parse(Buffer.concat(chunks).toString()),calls,headers};
}
const preview=await execute('preview','v1/selection-runtime');
assert.equal(preview.status,200);assert.equal(preview.body.mode,'candidate');assert.equal(preview.body.isolated,true);assert.equal(preview.headers['cache-control'],'no-store');
assert.equal(preview.calls.at(-1).url,'https://aione-acceptance-api-jjlnxogxta-an.a.run.app/api/v1/selection-candidate/mode');
for(const status of [401,403,503]){const r=await execute('preview','v1/selection-runtime',status);assert.equal(r.status,status);assert.equal(r.body.error,'upstream_auth_or_config_error');}
const forbidden=await execute('preview','v1/selection%2dworkspace/records');assert.equal(forbidden.status,403);assert.equal(forbidden.calls.length,0);
const production=await execute('production','v1/selection-runtime');assert.equal(production.body.mode,'production');assert.equal(production.body.allowFinalization,true);
assert.equal(production.calls.at(-1).url,'https://aione-backend-current-jjlnxogxta-an.a.run.app/api/v1/selection-runtime');
console.log('PASS real bridge transport: preview cannot inherit production mode or bypass via headers/encoded paths; upstream auth errors and production runtime preserved');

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
