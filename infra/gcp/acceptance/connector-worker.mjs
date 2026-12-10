import {readFile,appendFile} from 'node:fs/promises';
import {join} from 'node:path';
import {createCandidateTransport} from './connector-transport.mjs';
import {nativeERP as executeNativeERP} from './isolated-native-erp.mjs';
import {executeProductFiles} from '../../../apps/systems/aione/backend/scripts/product-file-command.mjs';
import {processCloudStatus} from '../../../apps/systems/aione/backend/scripts/product-cloud-status.mjs';
const root='/srv/aione-acceptance';
const cfg=JSON.parse(await readFile(root+'/config/connector.json','utf8'));
if(cfg.environment!=='acceptance'||cfg.nativeERP?.appContainer!=='aione-selection-candidate-erp'||cfg.nativeERP?.databaseContainer!=='aione-selection-candidate-db'||cfg.nativeERP?.productRoot!==root+'/isolated-product-files')throw Error('Cloud acceptance configuration required');
const api=createCandidateTransport();
const nativeERP=(kind,payload)=>executeNativeERP(kind,payload,cfg.nativeERP);
if(!cfg.parameterVersion)throw Error('Reviewed candidate parameter version required');
if(cfg.cloudSync&&(cfg.cloudSync.scope!=='selection-candidate'||cfg.cloudSync.remote!=='aione-selection-candidate:'))throw Error('Dedicated candidate Drive configuration required');
process.env.AIONE_PRODUCT_FILE_STATE=root+'/isolated-file-state';
async function evidence(value){await appendFile(join(root,'logs','connector-evidence.jsonl'),JSON.stringify({at:new Date().toISOString(),...value})+'\n');}
async function commands(){
 for(const job of (await api('/connector/commands/claim',{})).jobs){
  let result;
  let leaseError;
  const heartbeat=setInterval(()=>{api('/connector/commands/'+job.id+'/heartbeat',{leaseToken:job.lease_token}).catch(error=>{leaseError=error;});},30000);
  try{
   if(job.kind==='formal_number')result=nativeERP('formal_number',job.payload);
   else if(job.kind==='product_files')result=await executeProductFiles(job,{erp:async(_name,request)=>nativeERP('files',request),api});
   else result={status:'failed',result:{message:'独立验收连接器不执行此任务类型'}};
  }catch(error){result={status:'failed',result:{message:error.message}};}
  finally{clearInterval(heartbeat);}
  if(leaseError)throw leaseError;
  await api('/connector/commands/'+job.id+'/result',{...result,leaseToken:job.lease_token});
  await evidence({kind:job.kind,id:job.id,selectionId:job.selection_id,status:result.status,result:result.result});
 }
}
async function cycle(){
 const profile=nativeERP('profile',{}); // Recheck isolation and fixture identity before any queue claim.
 if(!profile.employeeId||profile.status==='failed')throw Error('Candidate ERP fixture identity unavailable');
 await commands();
 for(const job of (await api('/connector/claim',{formal:true})).jobs){
  let result;
  try{
   if(job.payload.testOnly!==false||['allowPublish','allowPaidAI','allowEmail'].some(k=>job.payload[k]!==false))throw Error('Unexpected external-action flags');
   const assets=[];for(const a of job.payload.assets)assets.push({...a,base64:(await api('/connector/jobs/'+job.id+'/assets/'+a.id,undefined,true)).toString('base64')});
   result=nativeERP('intake',{payload:job.payload,assets,parameterConflict:job.payload.parameterVersion!==cfg.parameterVersion});
  }catch(error){result={status:'failed',result:{message:error.message}};}
  await api('/connector/jobs/'+job.id+'/result',{...result,leaseToken:job.lease_token});
  await evidence({kind:'item_intake',id:job.id,selectionId:job.selection_id,status:result.status,result:result.result});
 }
 await commands();
 if(cfg.cloudSync)await processCloudStatus({api,stateRoot:process.env.AIONE_PRODUCT_FILE_STATE,config:cfg.cloudSync});
 await api('/connector/health',{state:'succeeded'});
}
do{
 try{await cycle();console.log('Candidate isolated cycle completed');}
 catch(error){await evidence({state:'failed',message:error.message});console.error('Candidate isolated cycle failed; see private evidence');if(process.env.AIONE_CANDIDATE_ONCE==='1')throw error;}
 if(process.env.AIONE_CANDIDATE_ONCE==='1')break;
 await new Promise(resolve=>setTimeout(resolve,10000));
}while(true);
