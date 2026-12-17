import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import vm from 'node:vm';
const source=(await readFile(new URL('../preview/workspace-v11/intake-client.js',import.meta.url),'utf8')).replace(/^import .*;\r?\n/gm,'').replace('export async function','async function');
function fixture(){
 const nodes=[];class Element{constructor(){this.children=[];this.hidden=false;this.isConnected=true;this.dataset={};nodes.push(this);}setAttribute(){}before(){}append(x){this.children.push(x);}prepend(x){this.children.unshift(x);}remove(){this.removed=true;}replaceChildren(){this.children=[];}querySelector(){return new Element();}querySelectorAll(){return [];}contains(){return true;}}
 const root=new Element(),host=new Element(),add=new Element();root.querySelector=s=>s==='[data-add]'?add:host;
 const requests=[],draws=[],subscriptions=[];
 class MutationObserver{observe(){}disconnect(){}}
 const context=vm.createContext({location:{hostname:'aione.miwa-happyhouse.com'},document:{body:{},createElement:()=>new Element()},MutationObserver,subscribeBusinessSync:options=>{subscriptions.push(options);return {close(){}};},FormData,AbortSignal,crypto,console,
 fetch:(url,options)=>new Promise((resolve,reject)=>requests.push({url,options,resolve:b=>resolve({ok:true,json:async()=>b}),reject})),
 mountAsideContent:()=>()=>{},mountDiscoveryChannels:()=>{},mountDiscoveryWorkspace:()=>({setItems:r=>draws.push(r)}),receiveBrowserHandoff:async()=>{},resolveEmployeeLogin:async()=>{}});
 vm.runInContext(source,context);return {nodes,root,host,add,requests,draws,subscriptions,context};
}
const tick=()=>new Promise(resolve=>setImmediate(resolve));
for(const reject of [false,true]){
 const f=fixture();const done=f.context.mountPersistentDiscovery(f.root,{modal:()=>{}});
 assert(f.nodes.some(x=>x.textContent==='正在加载商品发现…'));assert(f.add.disabled);
 assert.deepEqual(f.requests.map(r=>r.url.split('/').at(-1)),['mode','me']);
 f.requests[0].resolve({production:true});f.requests[1].resolve({personId:'86000',name:'test'});await tick();
 assert.equal(f.draws.length,1,'workspace must render before sources completes');assert.equal(f.add.disabled,false);
 assert(f.requests[2].options.signal instanceof AbortSignal);
 if(reject)f.requests[2].reject(Error('network'));else f.requests[2].resolve({records:[{id:'retained'}]});await done;
 assert(f.nodes.filter(x=>x.textContent==='正在读取商品记录…').every(x=>x.removed));
 if(reject){const retry=f.nodes.find(x=>x.textContent==='重新加载');assert(retry);const pending=retry.onclick();await tick();f.requests[3].resolve({production:true});f.requests[4].resolve({personId:'86000',name:'test'});await tick();f.requests[5].resolve({records:[{id:'recovered'}]});await pending;assert.equal(f.draws.at(-1)[0].id,'recovered');}
 else assert.equal(f.draws.at(-1)[0].id,'retained');
 assert.equal(f.subscriptions.length,1,'one subscription after successful initial load or retry');
}
const f=fixture(),done=f.context.mountPersistentDiscovery(f.root,{modal:()=>{}});f.root.isConnected=false;f.requests[0].resolve({production:true});f.requests[1].resolve({personId:'86000'});await done;assert.equal(f.draws.length,0);assert.equal(f.requests.length,2);
console.log('PASS: immediate loading state, parallel identity reads, workspace before records, bounded reads, error retry, stale navigation guard');
