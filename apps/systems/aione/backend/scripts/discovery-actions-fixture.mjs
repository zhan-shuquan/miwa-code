import {selectionAssignmentFixture} from './selection-assignment-fixture.mjs';
import {createIntakeStore} from '../src/services/content-intake-service.mjs';
import {readFile} from 'node:fs/promises';
import {randomUUID} from 'node:crypto';
export async function discoveryActionsFixture(){
 const f=await selectionAssignmentFixture();
 for(const name of ['0210_product_discovery','0215_discovery_business_closeout'])await f.pool.query(await readFile(new URL('../../../../../data-code/migrations/'+name+'.sql',import.meta.url),'utf8'));
 const store=createIntakeStore(f.pool),actors={};
 for(const id of ['86000','86001'])actors[id]=await store.authenticate(await store.issue({personId:id,displayName:'合成员工'+id,role:'employee'}));
 const command=(actor,id,action,extra={})=>store.command(actors[actor],id,{action,...extra},randomUUID());
 const records=[];
 for(let i=0;i<45;i++){
  const url=i===1?'https://item.rakuten.co.jp/isolated/discovery-test':'https://detail.1688.com/offer/'+('999260123000'+i)+'.html';
  const id=(await store.intake(actors['86000'],{url},randomUUID())).results[0].id;
  if(i<30)await command(i===2?'86001':'86000',id,'claim');
  records.push({id,url});
 }
 const handle=fn=>async(req,res)=>{try{res.json(await fn(req));}catch(e){res.status(e.status||e.statusCode||500).json({error:e.message});}};
 const actor=req=>actors[req.aioneIdentity.personId];
 const base='/api/v1/discovery/workspace';
 f.app.get(base+'/mode',handle(()=>({enabled:true,production:false})));
 f.app.get(base+'/me',handle(req=>({...actor(req),credential:undefined})));
 f.app.get(base+'/sources',handle(async req=>({records:await store.list(actor(req)),deleted:await store.deleted(actor(req))})));
 f.app.get(base+'/sources/:id',handle(req=>store.detail(actor(req),req.params.id)));
 f.app.post(base+'/sources',handle(req=>store.intake(actor(req),req.body,req.get('idempotency-key'))));
 f.app.post(base+'/sources/:id/command',handle(req=>store.command(actor(req),req.params.id,req.body,req.get('idempotency-key'))));
 return {...f,store,actors,command,records};
}
