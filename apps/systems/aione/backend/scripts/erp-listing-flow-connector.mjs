// @ts-check
// Independent lane of the existing connector: AutoDesign, picture hand-over and Rakuten
// listing for products already created in ERP. ERP runs the long work in its own queues;
// every call here is short, so employees and the numbering lane never wait for it.
const SCRIPT='erp-listing-flow.py';
const COMMAND_TIMEOUT=280000;

/** @param {{erp:Function,api:Function,audit?:Function}} deps */
export function createListingFlowCycle({erp,api,audit=async()=>{}}){
  const image=async job=>{
    let body;
    try{
      const reply=await erp(SCRIPT,{action:'image',itemCode:job.itemCode,assetId:job.assetId,sha256:job.sha256});
      body=reply.status==='succeeded'?reply.result:{error:'image_unavailable'};
    }catch{body={error:'image_unavailable'};}
    await api('/connector/listing/images/'+job.id,{...body,leaseToken:job.leaseToken});
  };
  const command=async job=>{
    const payload={...job.payload};
    let reply;
    try{
      if(job.file)payload.base64=(await api('/connector/listing/commands/'+job.id+'/file',undefined,true)).toString('base64');
    }catch(error){reply={status:'failed',result:{message:'未能读取上传的图片，请重新提交'}};console.warn('Listing file unavailable: '+(error.status||'network'));}
    if(!reply)try{reply=await erp(SCRIPT,{action:'command',id:job.id,selectionId:job.selectionId,itemCode:job.itemCode,kind:job.kind,payload},COMMAND_TIMEOUT);}
    // ERP may have accepted the request before the reply was lost. Never send it again from here.
    catch{reply={status:'unknown',result:{message:'ERP未返回结果，未重复提交；以ERP当前状态为准'}};}
    await api('/connector/listing/commands/'+job.id+'/result',{status:reply.status,result:reply.result,leaseToken:job.leaseToken});
    await audit({type:'listing-command',id:job.id,kind:job.kind,status:reply.status});
  };
  const state=async items=>{
    if(!items.length)return;
    const reply=await erp(SCRIPT,{action:'state',items},COMMAND_TIMEOUT);
    if(reply.status!=='succeeded')throw Error('ERP listing state unavailable');
    await api('/connector/listing/state',reply.result);
  };
  return async function cycle(){
    try{
      const work=await api('/connector/listing/claim',{});
      const results=await Promise.allSettled([
        (async()=>{for(const job of work.commands)await command(job);})(),
        (async()=>{for(const job of work.images)await image(job);})(),
        state(work.items),
      ]);
      for(const r of results)if(r.status==='rejected')console.warn('Listing lane pending: '+(r.reason?.status||r.reason?.code||'erp_unavailable'));
      return work.commands.length+work.images.length+work.items.length;
    }catch(error){
      console.warn('Listing lane unavailable: '+(error.status||error.code||'network'));
      return 0;
    }
  };
}
