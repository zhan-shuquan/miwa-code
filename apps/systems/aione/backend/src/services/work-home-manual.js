import { createHash } from 'node:crypto';
import { HOME_REGISTRY } from '../../../js/config/home-registry.js';
import { recordBusinessEvent } from './event-service.js';

export function workError(message, status=400) { return Object.assign(new Error(message), {status,statusCode:status}); }
export function fullText(value, maxBytes=1024*1024) {
  if(value!==undefined && value!==null && typeof value!=='string')throw workError('请输入文字');
  const text=value??'';
  if(Buffer.byteLength(text)>maxBytes)throw workError('内容超过保存上限，尚未保存。请将完整原文保存到Drive并添加原始链接。',413);
  if(text.includes('\0'))throw workError('内容包含不支持的空字符，尚未保存');
  return text;
}
export function requestKey(body, required=false) {
  const key=body?.requestId;
  if(!key&&!required)return null;
  if(typeof key!=='string'||! /^[a-zA-Z0-9_-]{16,100}$/.test(key))throw workError('缺少有效保存请求编号，请刷新后重试');
  return key;
}
function digest(value){return createHash('sha256').update(JSON.stringify(value)).digest('hex');}
export function receiptId(workId, personId, key){return 'evi_request_'+digest([workId,personId,key]);}
export async function replayMutation(client,row,context,body,operation){
  const key=requestKey(body);
  if(!key)return null;
  const {rows}=await client.query('SELECT * FROM public.work_evidence WHERE id=$1',[receiptId(row.id,context.personId,key)]);
  if(!rows.length)return null;
  if(rows[0].payload?.requestDigest!==digest([operation,body]))throw workError('此请求编号已用于不同内容，请重新打开表单提交',409);
  return rows[0];
}
export function requireVersion(row,body,required=Boolean(row.metadata?.manualWork)){
  if(body?.recordVersion===undefined&&!required)return;
  if(!Number.isInteger(body?.recordVersion)||body.recordVersion!==row.record_version)throw workError('其他设备已更新此工作。内容尚未保存，请保留草稿并刷新后核对重试。',409);
  if(required)requestKey(body,true);
}
export function receiptPayload(body,operation,extra={}) {return {...extra,...(requestKey(body)?{requestDigest:digest([operation,body])}:{})};}
export function normalizedLink(value){
  const raw=fullText(value,8192).trim();
  if(!raw)return {uri:null,driveFileId:null};
  let url;try{url=new URL(raw);}catch{throw workError('资料链接无效');}
  if(!['https:','http:'].includes(url.protocol)||url.username||url.password)throw workError('资料链接必须为http或https地址');
  const google=['drive.google.com','docs.google.com'].includes(url.hostname);
  const fileId=google?(url.pathname.match(/\/(?:d|folders)\/([\w-]+)/)?.[1]||url.searchParams.get('id')):null;
  return {uri:raw,driveFileId:fileId&&/^[\w-]+$/.test(fileId)?fileId:null};
}
export function validatePlan(body){
  if(!Array.isArray(body.steps)||body.steps.length>200)throw workError('工作步骤必须为清单，最多200项');
  const ids=new Set();
  const steps=body.steps.map(s=>{
    if(!s||typeof s.id!=='string'||! /^[\w-]{1,100}$/.test(s.id)||ids.has(s.id))throw workError('工作步骤编号重复或无效');
    ids.add(s.id);
    const text=fullText(s.text,12000);
    if(!text.trim()||typeof s.done!=='boolean')throw workError('请填写步骤内容及完成状态');
    return {id:s.id,parentId:s.parentId||null,text,done:s.done};
  });
  const byId=new Map(steps.map(s=>[s.id,s]));
  for(const s of steps){
    const seen=new Set([s.id]);let p=s.parentId;
    while(p){if(!byId.has(p)||seen.has(p))throw workError('子步骤关联无效或形成循环');seen.add(p);p=byId.get(p).parentId;}
  }
  const currentStepId=body.currentStepId||null;
  if(currentStepId&&!ids.has(currentStepId))throw workError('当前步骤不存在');
  const plan={workPlan:{steps,currentStepId},nextAction:fullText(body.nextAction,12000)};
  // Optional V1.1 recovery fields live on the existing Work Item, not a new object.
  if(body.resume!==undefined){
    const r=body.resume;
    if(!r||typeof r!=='object'||Array.isArray(r)||typeof r.paused!=='boolean')throw workError('恢复状态无效');
    const drafts=r.drafts;
    if(!drafts||typeof drafts!=='object'||Array.isArray(drafts))throw workError('草稿结构无效');
    const clean=Object.create(null);
    let bytes=0;
    for(const [id,value] of Object.entries(drafts)){
      if(!ids.has(id))throw workError('草稿关联步骤不存在');
      const text=fullText(value);
      bytes+=Buffer.byteLength(text);
      if(bytes>1024*1024)throw workError('草稿总量超过保存上限，尚未保存',413);
      if(text)clean[id]=text;
    }
    plan.resume={paused:r.paused,pauseNote:fullText(r.pauseNote,12000),drafts:clean};
  }
  return plan;
}

export async function createManualWork(client,body,context,loadAccessibleWork){
  if(!context.personId)throw workError('请先登录',401);
  const key=requestKey(body,true),id='wrk_manual_'+digest([context.personId,key]);
  await client.query('SELECT pg_advisory_xact_lock(hashtext($1))',[id]);
  const previous=(await client.query('SELECT * FROM public.work_items WHERE id=$1',[id])).rows[0];
  const fingerprint=digest(body);
  if(previous){if(previous.metadata?.creationDigest!==fingerprint)throw workError('此请求已保存另一项工作，请打开原工作核对',409);return previous;}
  const description=fullText(body.content);
  if(!description.trim())throw workError('请输入工作内容');
  let source=null;
  if(body.sourceWorkId){const found=await loadAccessibleWork(client,body.sourceWorkId,context,false);if(!found.row||!found.access?.canRead)throw workError('无权使用此工作关联',403);source=found.row;}
  const homeId=body.homeId||source?.metadata?.homeId||null;
  if(homeId&&(typeof homeId!=='string'||!Object.hasOwn(HOME_REGISTRY,homeId)))throw workError('请选择正式十二之家');
  const metadata={visibility:'private',manualWork:true,creationDigest:fingerprint,homeId,workPlan:{steps:[],currentStepId:null},nextAction:''};
  for(const field of ['projectId','projectCode','projectName'])if(source?.metadata?.[field])metadata[field]=source.metadata[field];
  const {rows}=await client.query(`INSERT INTO public.work_items
    (id,title,description,work_type,status,owner_person_id,responsible_person_id,created_by_person_id,assigned_by_person_id,verifier_person_id,updated_by_person_id,business_id,related_object_type,related_object_id,metadata,source_system)
    VALUES($1,$2,$3,'manual','pending',$4,$4,$4,$4,$4,$4,$5,$6,$7,$8::jsonb,$9) RETURNING *`,
    [id,description.trim().split('\n')[0].slice(0,160),description,context.personId,source?.business_id||null,source?.related_object_type||null,source?.related_object_id||null,JSON.stringify(metadata),context.sourceSystem]);
  await recordBusinessEvent(client,{eventType:'work-items.created',objectType:'work_item',objectId:id,context,payload:{sourceWorkId:source?.id||null,homeId,manual:true}});
  return rows[0];
}

export async function savePlan(client,row,context,body,loadAccessibleWork){
  requestKey(body,true);
  const replay=await replayMutation(client,row,context,body,'plan');
  if(replay)return row;
  requireVersion(row,body,true);
  if(['completed','cancelled','archived'].includes(row.status))throw workError('已结束工作不能修改步骤',409);
  const plan=validatePlan(body);
  const homeId=body.homeId===undefined?row.metadata?.homeId:body.homeId||null;
  if(homeId&&(typeof homeId!=='string'||!Object.hasOwn(HOME_REGISTRY,homeId)))throw workError('请选择正式十二之家');
  const metadata={...row.metadata,...plan,homeId};
  let association={businessId:row.business_id,relatedObjectType:row.related_object_type,relatedObjectId:row.related_object_id};
  if(body.sourceWorkId){
    if(!row.metadata?.manualWork)throw workError('原业务生成的工作关联由原业务管理，不能在此修改',409);
    if(body.sourceWorkId===row.id)throw workError('请选择其他已有工作关联');
    const source=await loadAccessibleWork(client,body.sourceWorkId,context,false);
    if(!source.row||!source.access?.canRead)throw workError('无权继承此工作关联',403);
    association={businessId:source.row.business_id,relatedObjectType:source.row.related_object_type,relatedObjectId:source.row.related_object_id};
    for(const field of ['projectId','projectCode','projectName']){delete metadata[field];if(source.row.metadata?.[field])metadata[field]=source.row.metadata[field];}
  }
  const evidenceId=receiptId(row.id,context.personId,body.requestId);
  await client.query(`INSERT INTO public.work_evidence(id,work_item_id,person_id,business_id,related_object_type,related_object_id,evidence_type,action_code,summary,payload,source_system)
    VALUES($1,$2,$3,$4,$5,$6,'execution_note','work_plan_saved','保存工作清单及恢复位置',$7::jsonb,$8)`,
    [evidenceId,row.id,context.personId,row.business_id,row.related_object_type,row.related_object_id,JSON.stringify(receiptPayload(body,'plan',{previousPlan:row.metadata?.workPlan||null,workPlan:plan.workPlan,nextAction:plan.nextAction,...(plan.resume?{resume:{paused:plan.resume.paused,draftStepIds:Object.keys(plan.resume.drafts)}}:{}),homeId,projectId:metadata.projectId||null,association,previousAssociation:{businessId:row.business_id,relatedObjectType:row.related_object_type,relatedObjectId:row.related_object_id}})),context.sourceSystem]);
  const {rows}=await client.query(`UPDATE public.work_items SET metadata=$2::jsonb,updated_at=NOW(),updated_by_person_id=$3,record_version=record_version+1,business_id=$4,related_object_type=$5,related_object_id=$6 WHERE id=$1 RETURNING *`,[row.id,JSON.stringify(metadata),context.personId,association.businessId,association.relatedObjectType,association.relatedObjectId]);
  await recordBusinessEvent(client,{eventType:'work.plan_saved',objectType:'work_item',objectId:row.id,context,payload:{evidenceId}});
  return rows[0];
}
