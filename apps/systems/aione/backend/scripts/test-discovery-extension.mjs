import vm from 'node:vm';import {readFile} from 'node:fs/promises';import assert from 'node:assert/strict';
let listener,revoked=false;const created=[],calls=[],state={};const origin='https://aione.miwa-happyhouse.com';
const chrome={runtime:{getURL:path=>'chrome-extension://test/'+path,onMessage:{addListener:fn=>listener=fn}},storage:{local:{get:async()=>({...state}),set:async v=>Object.assign(state,v),remove:async key=>delete state[key]}},tabs:{create:async opts=>{created.push(opts);return {id:12};}}};
const fetch=async(url,opts)=>{calls.push({url,opts});if(url.endsWith('/start'))return {ok:true,json:async()=>({device_code:'test-pair',verification_uri:origin+'/device-authorization.html#test'})};if(url.endsWith('/exchange'))return {ok:true,json:async()=>({access_token:'dv_engineering_fixture'})};return {ok:!revoked,status:revoked?401:200,json:async()=>revoked?{error:'revoked'}:{saved:1}};};
vm.runInNewContext(await readFile(new URL('../../browser-extension/background.js',import.meta.url),'utf8'),{chrome,URL,Date,Error,Object,JSON,crypto,fetch});
const send=(message,sender={url:'chrome-extension://test/popup.html'})=>new Promise(resolve=>listener(message,sender,resolve));
assert.equal(await send({type:'authorize-device'},{url:'https://evil.example'}),null);assert.equal(calls.length,0);
assert.match((await send({type:'add-discovery',url:'https://example.com/product'})).error,/授权/);
assert.equal((await send({type:'authorize-device'})).ok,true);assert.equal(created.length,1);
assert.equal((await send({type:'device-status'})).authorized,true);assert.equal(state.pair,undefined);
assert.equal((await send({type:'add-discovery',url:'https://example.com/product'})).ok,true);
assert.equal(calls.at(-1).url,origin+'/api/v1/discovery/sources');assert.equal(calls.at(-1).opts.headers.authorization,'Bearer dv_engineering_fixture');
assert.equal(created.length,1,'One-click send must not open another confirmation page');assert.equal(JSON.parse(calls.at(-1).opts.body).discoverer,undefined);
revoked=true;assert.match((await send({type:'add-discovery',url:'https://example.com/product'})).error,/失效/);assert.equal(state.device,undefined);
const handoff=await readFile(new URL('../../preview/workspace-v11/browser-handoff.js',import.meta.url),'utf8');assert.ok(handoff.indexOf('button.onclick')<handoff.indexOf("await api('sources'"),'Legacy URL payload writes require explicit confirmation');
console.log('PASS popup-only authorization, trusted origin, private local token, one-click send without confirmation, no spoofed discoverer, revoked token removed, legacy URL requires confirmation');

