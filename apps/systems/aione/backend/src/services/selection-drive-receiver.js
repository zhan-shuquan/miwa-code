import {parseIntakeWorkbook,fingerprint} from './selection-intake-contract.js';
import {createSelectionCollector} from './selection-collector.js';
import {recordSelectionWork} from './selection-workflow.js';
import {listDriveFolderFiles,fetchDriveFileStream} from '../integrations/google-drive-client.js';
import {uploadPolicy} from './selection-upload-policy.js';
import {createSelectionZipReceiver} from './selection-source-zip.js';
import {personalDriveBindings} from './selection-drive-folder-bindings.js';

// Transport adapter only: Drive and the existing pool use one collector,
// identity index, number allocator, product object and work evidence service.
export function createSelectionDriveReceiver({pool,listFiles=listDriveFolderFiles,fetchFile=fetchDriveFileStream}){
 const receiveZip=createSelectionZipReceiver({pool,fetchFile});
 const config=async key=>(await pool.query('SELECT value FROM selection_workspace_config WHERE key=$1',[key])).rows[0]?.value;
 const tx=async fn=>{const c=await pool.connect();try{await c.query('BEGIN');const value=await fn(c);await c.query('COMMIT');return value;}catch(e){await c.query('ROLLBACK');throw e;}finally{c.release();}};
 const person=req=>req.aioneIdentity.personId;
 const collector=createSelectionCollector({pool,tx,actor:person,person,
  requireGrant:async(req,key)=>{if(!(await config('pool-grants'))?.[person(req)]?.[key])throw Error('来源人员未获选品收集权限');},
  snapshot:async()=>{const s=await config('erp');if(!s)throw Error('缺少已审核规则快照');return s;},
  publicView:r=>({id:r.id,selectionNo:r.selection_no,selector:r.created_by_person_id}),
  event:async(c,req,r,action,detail)=>{await c.query('INSERT INTO selection_workspace_events(selection_id,actor_id,action,version,detail) VALUES($1,$2,$3,$4,$5)',[r.id,person(req),action,r.record_version,detail]);await recordSelectionWork(c,r,action,{personId:person(req),detail});},
  allowRemoteFetch:false,refreshSourceFacts:true,
 });
 return async function receive({folderId,driveId,fileIds,allowedMembers,folderBindings=personalDriveBindings(folderId)}){
  if(!folderId)throw Error('未配置选品接收目录');
  const employees=(await config('erp-employees'))?.employees||[];
  const eligible=employees.filter(e=>e.status==='Active'&&(!allowedMembers||allowedMembers.includes(e.memberId)));
  const files=await listFiles({folderId,driveId,pageSize:1000});
  const summaries=[];
  const sources=[{folderId,files,memberId:null}];
  for(const [childId,memberId] of Object.entries(folderBindings)){
   // IDs are explicitly approved bindings, never inferred from a folder name.
   const child=files.find(f=>f.id===childId&&f.mimeType==='application/vnd.google-apps.folder');
   if(!child){summaries.push({folderId:childId,status:'needs_review',error:'绑定目录不在正式接收目录下，未扫描'});continue;}
   if(eligible.filter(e=>e.memberId===memberId).length!==1){summaries.push({folderId:childId,status:'needs_review',error:'绑定会员不是唯一有效在职人员，未扫描'});continue;}
   try{sources.push({folderId:childId,memberId,files:await listFiles({folderId:childId,driveId,pageSize:1000})});}
   catch(e){summaries.push({folderId:childId,status:'failed',error:e.message});}
  }
  for(const sourceFolder of sources){
  for(const file of sourceFolder.files.filter(f=>/\.(xlsx|xls|csv)$/i.test(f.name)&&(!fileIds||fileIds.includes(f.id)))){
   let batchId;
   try{
    if(Number(file.size)>uploadPolicy.maxBytes)throw Error('来源文件超过上传限制');
    const fetched=await fetchFile({fileId:file.id,mimeType:file.mimeType});
    const chunks=[];let size=0;for await(const chunk of fetched.stream){size+=chunk.length;if(size>uploadPolicy.maxBytes)throw Error('来源文件超过上传限制');chunks.push(Buffer.from(chunk));}
    const bytes=Buffer.concat(chunks),hash=fingerprint(bytes);
    batchId='sib_'+fingerprint(file.id+':'+hash).slice(0,32);
    await pool.query(`INSERT INTO selection_import_batches(id,source_file_id,source_file_name,source_file_hash,source_file_modified_at,source_file_size,status,started_at,source_system)
      VALUES($1,$2,$3,$4,$5,$6,'processing',now(),'aione-unified-drive-inbox') ON CONFLICT(id) DO UPDATE SET status='processing',started_at=now()`,[batchId,file.id,file.name,hash,file.modifiedTime||null,size]);
    const parsed=await parseIntakeWorkbook(bytes,file.name),items=[];
    for(const row of parsed.rows){
     const group=String(row.sourceFacts?.group||'').trim();
     const groupMatches=eligible.filter(e=>[e.memberId,e.employeeId,e.name,e.prefix].filter(Boolean).includes(group));
     const matches=sourceFolder.memberId?eligible.filter(e=>e.memberId===sourceFolder.memberId):groupMatches;
     const namedMembers=employees.filter(e=>[e.memberId,e.employeeId,e.name,e.prefix].filter(Boolean).includes(group));
     const personalConflict=group&&(namedMembers.length?namedMembers.length!==1||namedMembers[0].memberId!==sourceFolder.memberId:/^8[0-9]{4}$/.test(group)&&group!==sourceFolder.memberId);
     if(sourceFolder.memberId&&personalConflict){
      items.push({line:row.line,state:'unresolved',reason:'表格所属分组与固定目录绑定会员冲突',group});continue;
     }
     if(row.error||matches.length!==1){items.push({line:row.line,state:'unresolved',reason:row.error||'来源分组未唯一匹配已授权在职员工',group});continue;}
     const member=matches[0];
     // Root files retain group attribution; bound folders use the fixed member, never the operator.
     row.sourceFacts={...row.sourceFacts,drive:{fileId:file.id,fileName:file.name,sha256:hash,modifiedTime:file.modifiedTime||null}};
     if(sourceFolder.memberId)row.sourceFacts.drive={...row.sourceFacts.drive,folderId:sourceFolder.folderId,attribution:'fixed-folder-binding',memberId:sourceFolder.memberId};
     const zip=sourceFolder.files.find(f=>new RegExp('^1688_'+row.source?.platformId+'(?:[ _-].*)?\\.zip$','i').test(f.name));
     if(zip)row.sourceFacts.materialZip={fileId:zip.id,name:zip.name,modifiedTime:zip.modifiedTime||null};
     const result=await collector.collect({aioneIdentity:{personId:member.memberId},body:{requestKey:'drive:'+fingerprint(file.id+':'+JSON.stringify(row)),candidates:[row]}});
     items.push(...result.items);
     const saved=result.items.find(i=>i.id);
     if(zip&&saved){
      try{const material=await receiveZip({selectionId:saved.id,sourceKey:row.source.key,file:zip,actor:member.memberId});items.push({...material,materialState:material.state,state:'material',selectionId:saved.id});}
      catch(e){if(e.code==='selection_source_zip_review')items.push({state:'unresolved',line:row.line,reason:e.message,fileId:zip.id});else throw e;}
     }
    }
    const errors=items.filter(i=>['unresolved','invalid','suspected'].includes(i.state)).length;
    await pool.query(`UPDATE selection_import_batches SET status=$2,record_count=$3,created_count=$4,updated_count=$5,skipped_count=$6,error_count=$7,result_data=$8,finished_at=now() WHERE id=$1`,[batchId,errors?'failed':'completed',items.length,items.filter(i=>i.state==='created').length,items.filter(i=>i.state==='updated').length,items.filter(i=>i.state==='duplicate').length,errors,{items}]);
    summaries.push({fileId:file.id,batchId,status:errors?'needs_review':'completed',items});
   }catch(e){
    // Invalid business input stays visible in the existing batch review queue.
    // Only transport/database/runtime failures fail the scheduled execution.
    const review=['selection_import_headers_unrecognized','selection_source_zip_review'].includes(e.code);
    if(batchId)await pool.query("UPDATE selection_import_batches SET status='failed',error_count=1,result_data=$2,finished_at=now() WHERE id=$1",[batchId,{error:e.message,code:e.code||null,needsReview:review}]);
    summaries.push({fileId:file.id,batchId,status:review?'needs_review':'failed',error:e.message});
   }
  }
  }
  return {scanned:sources.reduce((n,s)=>n+s.files.length,0),imports:summaries};
 };
}
