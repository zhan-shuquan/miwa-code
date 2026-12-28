// Supervised acceptance of ONE approved real product: the real workbench, routes and connector
// lane on an isolated local database, against the real ERP container. Never a deployment.
// Every other product is refused here, and publishing stays locked unless named explicitly.
import {spawn} from 'node:child_process';
import {readFile,appendFile} from 'node:fs/promises';
import {gzipSync} from 'node:zlib';
import {listingFixture} from './listing-flow-fixture.mjs';

/** Refuse anything outside the approved product before it can reach ERP. */
export function guard(input,{itemCode,selectionId,publishItem=''}){
  const same=x=>x.itemCode===itemCode&&x.selectionId===selectionId;
  if(input.action==='state')return input.items.length>0&&input.items.every(same);
  if(input.action==='image')return input.itemCode===itemCode;
  if(input.action==='command')return same(input)&&(input.kind!=='publish'||publishItem===itemCode);
  return false;
}
const dockerBridge=async(script,input,timeoutMs=60000)=>{
  const source=gzipSync(await readFile(new URL(script,import.meta.url))).toString('base64');
  return new Promise((ok,no)=>{
    const child=spawn(process.env.DOCKER_EXE||'docker',['exec','-i','-e','MIWA_CONNECTOR_SITE=miwa-dev.localhost','-w','/home/frappe/frappe-bench','miwa-erp-dev-backend-1','env/bin/python','-c',
      `import base64,gzip; exec(gzip.decompress(base64.b64decode('${source}')))`],{windowsHide:true});
    let out='',error='';const timer=setTimeout(()=>{child.kill();no(Error('ERP bridge timeout'));},timeoutMs);
    child.stdout.on('data',d=>out+=d);child.stderr.on('data',d=>error+=d);child.on('error',no);
    child.on('close',code=>{clearTimeout(timer);if(code)return no(Error(error.slice(-1500)));try{ok(JSON.parse(out));}catch{no(Error('ERP response invalid'));}});
    child.stdin.end(JSON.stringify(input));
  });
};
export async function acceptance({itemCode,selectionId,title,port=8790,publishItem='',bridge=dockerBridge,log=async()=>{}}){
  if(!itemCode||!selectionId||!title)throw Error('Approved item, selection id and title are required');
  const erp={bridge:async(script,input,timeout)=>{
    if(!guard(input,{itemCode,selectionId,publishItem})){
      await log({refused:input.action,kind:input.kind});
      return {status:'failed',result:{message:input.kind==='publish'?'验收环境未开放上架，未提交':'不在本次验收范围，未执行'}};
    }
    const reply=await bridge(script,input,timeout);
    if(input.action==='command')await log({command:input.id,kind:input.kind,status:reply.status,result:reply.result});
    return reply;
  }};
  const f=await listingFixture({port,erp,products:[{row:'assignment-test-1',code:itemCode,id:selectionId,title}]});
  await f.pool.query('UPDATE product_opportunities SET archived_at=now() WHERE id<>$1',[selectionId]);
  return f;
}
if(process.argv[1]?.endsWith('listing-flow-acceptance.mjs')){
  const {ACCEPT_ITEM:itemCode,ACCEPT_SELECTION_ID:selectionId,ACCEPT_TITLE:title,ACCEPT_LOG:file,ACCEPT_PUBLISH_ITEM:publishItem}=process.env;
  const log=async x=>{const line=JSON.stringify({at:new Date().toISOString(),itemCode,...x})+'\n';process.stdout.write(line);if(file)await appendFile(file,line);};
  const f=await acceptance({itemCode,selectionId,title,publishItem,log});
  console.log(`ACCEPTANCE ${f.base}/#/work?listing=${encodeURIComponent(selectionId)} real ERP, ${itemCode} only, publish ${publishItem===itemCode?'ENABLED':'locked'}`);
  // One cycle at a time, as in the connector.
  let stop=false;process.on('SIGINT',()=>stop=true);process.on('SIGTERM',()=>stop=true);
  while(!stop){const busy=await f.cycle();await new Promise(ok=>setTimeout(ok,busy?1000:5000));}
  await f.close();process.exit(0);
}
