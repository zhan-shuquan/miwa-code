import vm from 'node:vm';import {readFile} from 'node:fs/promises';import assert from 'node:assert/strict';
const code=await readFile(new URL('../../browser-extension/background.js',import.meta.url),'utf8');
function fixture(){
 let listener,now=Date.now(),mode='pending',fail='',saved=1,delay=0,timerFast=false;
 const state={},calls=[],tabs=[],levels=[];class Clock extends Date{static now(){return now;}}
 const chrome={runtime:{id:'test',getURL:p=>'chrome-extension://test/'+p,onMessage:{addListener:fn=>listener=fn}},storage:{local:{setAccessLevel:async o=>levels.push(o),get:async()=>structuredClone(state),set:async o=>Object.assign(state,structuredClone(o)),remove:async keys=>{for(const k of [].concat(keys))delete state[k];}}},tabs:{create:async o=>{tabs.push(o);return {id:1};}}};
 const fetch=async(url,opts)=>{calls.push({url,...opts});if(delay)await new Promise(r=>setTimeout(r,delay));if(fail==='timeout')return new Promise((_,reject)=>opts.signal.addEventListener('abort',()=>reject(Object.assign(Error('abort'),{name:'AbortError'}))));if(fail==='network')throw new TypeError('offline');if(fail==='html')return {ok:true,json:async()=>{throw Error('not json');}};
  if(url.endsWith('/start'))return {ok:true,json:async()=>({device_code:'fixture',verification_uri:mode==='evil'?'https://evil.invalid/steal':origin+'/device-authorization.html#fixture',expires_in:600})};
  if(url.endsWith('/exchange'))return mode==='expired'?{ok:false,status:410,json:async()=>({error:'expired'})}:{ok:true,json:async()=>mode==='approved'?{access_token:'dv_fixture_only',device_id:'fixture-id',expires_in:3600}:{error:mode==='slow'?'slow_down':'authorization_pending',interval:5}};
  return {ok:fail!=='revoked',status:fail==='revoked'?401:200,json:async()=>fail==='revoked'?{error:'revoked'}:{saved}};
 };
 const origin='https://aione.miwa-happyhouse.com';
 vm.runInNewContext(code,{chrome,URL,Date:Clock,Error,TypeError,Object,JSON,Number,Promise,Map,crypto,fetch,AbortController,setTimeout:(fn,ms)=>setTimeout(fn,timerFast?1:ms),clearTimeout});
 return {state,calls,tabs,levels,send:(m,s={id:'test',url:'chrome-extension://test/popup.html'})=>new Promise(r=>listener(m,s,r)),advance:ms=>now+=ms,set:o=>{if(o.mode!==undefined)mode=o.mode;if(o.fail!==undefined)fail=o.fail;if(o.saved!==undefined)saved=o.saved;if(o.delay!==undefined)delay=o.delay;if(o.timerFast!==undefined)timerFast=o.timerFast;}};
}
const passed=[];
{
 const f=fixture();assert.equal(await f.send({type:'authorize-device'},{id:'test',url:'https://evil.invalid'}),null);assert.equal(await f.send({type:'authorize-device'},{id:'other',url:'chrome-extension://test/popup.html'}),null);assert.equal(f.calls.length,0);assert.equal(f.levels[0].accessLevel,'TRUSTED_CONTEXTS');passed.push('only own popup; local storage trusted contexts');
 f.set({mode:'evil'});assert.match((await f.send({type:'authorize-device'})).error,/不可信/);assert.equal(f.tabs.length,0);passed.push('untrusted authorization redirect rejected');
}
{
 const f=fixture();f.set({delay:3});await Promise.all([f.send({type:'authorize-device'}),f.send({type:'authorize-device'})]);assert.equal(f.tabs.length,1);assert.equal(f.calls.length,1);
 assert.equal((await f.send({type:'device-status'})).pending,true);assert.equal((await f.send({type:'device-status'})).pending,true);assert.equal(f.calls.length,2);f.advance(6000);f.set({mode:'slow'});assert.equal((await f.send({type:'device-status'})).pending,true);f.advance(6000);f.set({mode:'approved'});assert.equal((await f.send({type:'device-status'})).authorized,true);assert.equal(f.state.pair,undefined);assert(!JSON.stringify(await f.send({type:'device-status'})).includes('dv_'));passed.push('double authorization, pending/slow polling, return after approval, no credential reply');
 const request={type:'add-discovery',url:'https://item.rakuten.co.jp/test/one'};const before=f.calls.length;await Promise.all([f.send(request),f.send(request)]);assert.equal(f.calls.length,before+1);assert.equal(f.tabs.length,1);const last=f.calls.at(-1);assert.equal(last.url,'https://aione.miwa-happyhouse.com/api/v1/discovery/sources');assert.equal(last.credentials,'omit');assert.deepEqual(Object.keys(JSON.parse(last.body)),['text','requestId']);passed.push('one click writes same canonical service; double-click single request; no identity injection');
 f.set({fail:'network'});assert.match((await f.send(request)).error,/网络/);const retryId=f.state.pendingSend.requestId;f.set({fail:''});assert.equal((await f.send(request)).ok,true);assert.equal(JSON.parse(f.calls.at(-1).body).requestId,retryId);passed.push('network retry keeps idempotency key');
 f.set({saved:0});assert.match((await f.send(request)).error,/未确认/);f.set({saved:1,fail:'revoked'});assert.match((await f.send(request)).error,/失效/);assert.equal(f.state.device,undefined);passed.push('zero saved never claims success; revoked token removed');
 await f.send({type:'view-discovery'});assert.equal(f.tabs.at(-1).url,'https://aione.miwa-happyhouse.com/preview/workspace-v11/index.html#/product-home?view=discovery');passed.push('original workspace destination');
}
{
 const f=fixture();await f.send({type:'authorize-device'});f.advance(601000);assert.equal((await f.send({type:'device-status'})).expired,true);assert.equal(f.state.pair,undefined);passed.push('expired pairing clears without another exchange');
 f.state.device={access_token:'dv_fixture_only',expiresAt:Date.now()+3600000};f.set({fail:'timeout',timerFast:true});assert.match((await f.send({type:'add-discovery',url:'https://example.com/product'})).error,/网络/);assert(f.state.pendingSend);passed.push('timeout leaves retryable request, not false success');
 f.set({fail:'',timerFast:false});await f.send({type:'authorize-device'});assert.equal(f.state.device,undefined);assert.match((await f.send({type:'add-discovery',url:'https://example.com/product'})).error,/授权/);passed.push('reauthorization disables previous account before sending');
}
const popup=await readFile(new URL('../../browser-extension/popup.js',import.meta.url),'utf8');assert(popup.includes("const origin='https://miwa-office.taild44d46.ts.net:8443'"));assert(popup.includes("sendStatus.textContent='已发送至商品发现'"));assert(!popup.slice(popup.indexOf('async function check()'),popup.indexOf('authorize.onclick')).includes('sendStatus'));passed.push('procurement handoff preserved; authorization polling does not overwrite send status');
console.log(JSON.stringify({passed:passed.length,checks:passed,scope:'isolated extension service-worker VM; not actual business acceptance'},null,2));
const handoff=await readFile(new URL('../../preview/workspace-v11/browser-handoff.js',import.meta.url),'utf8');assert.ok(handoff.indexOf('button.onclick')<handoff.indexOf("await api('sources'"),'Legacy URL payload writes require explicit confirmation');
