import JSZip from 'jszip';
import {randomUUID,createHash} from 'node:crypto';
import {imageDerivative} from './selection-image-preview.js';
const hash=b=>createHash('sha256').update(b).digest('hex');
export const sourceZipLimits=Object.freeze({compressed:100*1024*1024,total:300*1024*1024,entry:50*1024*1024,entries:1000});
const reject=message=>{throw Object.assign(Error(message),{code:'selection_source_zip_review'});};
export async function inspectSelectionZip(bytes){
 if(!bytes.length||bytes.length>sourceZipLimits.compressed)reject('ZIP为空或超过100MB');
 let zip;try{zip=await JSZip.loadAsync(bytes);}catch{reject('ZIP损坏或格式不受支持');}
 const entries=Object.values(zip.files);if(entries.length>sourceZipLimits.entries)reject('ZIP文件数量超过1000');
 let total=0;const files=[];
 for(const entry of entries){
  const name=String(entry.unsafeOriginalName||entry.name).replaceAll('\\','/');
  if(name.includes('\0')||name.startsWith('/')||/^[A-Za-z]:/.test(name)||name.split('/').includes('..'))reject('ZIP包含不安全路径');
  if((Number(entry.unixPermissions)&0xf000)===0xa000)reject('ZIP包含符号链接');
  if(entry.dir)continue;
  if(name.startsWith('__MACOSX/')||name.endsWith('/.DS_Store'))continue;
  if(Number(entry._data?.uncompressedSize)>sourceZipLimits.entry)reject('ZIP单文件超过50MB');
  const chunks=[];let size=0;
  await new Promise((resolve,rejectStream)=>{const stream=entry.internalStream('nodebuffer');stream.on('data',chunk=>{size+=chunk.length;total+=chunk.length;if(size>sourceZipLimits.entry||total>sourceZipLimits.total){stream.pause();rejectStream(Object.assign(Error('ZIP解压体积超过限制'),{code:'selection_source_zip_review'}));}else chunks.push(chunk);}).on('error',rejectStream).on('end',resolve).resume();});
  const buffer=Buffer.concat(chunks);if(!buffer.length)continue;
  const ext=name.split('.').pop().toLowerCase();
  const image=buffer.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10]))?'image/png':buffer[0]===255&&buffer[1]===216?'image/jpeg':buffer.toString('ascii',0,4)==='RIFF'&&buffer.toString('ascii',8,12)==='WEBP'?'image/webp':null;
  const sha256=hash(buffer);if(image){try{await imageDerivative({bytes:buffer,sha256},'thumbnail');}catch{reject('ZIP图片损坏或超过解码限制');}}
  const role=name.split('/').some(p=>/^(主图|main)$/i.test(p))?'source_main_image':name.split('/').some(p=>/sku/i.test(p))?'source_sku_image':name.split('/').some(p=>/详情/.test(p))?'source_detail_image':'source_other';
  const mime=image||({mp4:'video/mp4',mov:'video/quicktime',pdf:'application/pdf',txt:'text/plain',csv:'text/csv',xlsx:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'}[ext])||'application/octet-stream';
  files.push({name,bytes:buffer,sha256,mime,role,image:!!image});
 }
 if(!files.length)reject('ZIP没有可接收文件');return {sha256:hash(bytes),files};
}
export function createSelectionZipReceiver({pool,fetchFile}){
 return async function receiveZip({selectionId,sourceKey,file,actor}){
  const previous=(await pool.query('SELECT selection_workspace,created_by_person_id,archived_at FROM product_opportunities WHERE id=$1',[selectionId])).rows[0];
  if(previous?.selection_workspace?.pool?.source?.key!==sourceKey||previous.created_by_person_id!==actor)reject('ZIP来源或选品人员不匹配');
  if(previous.archived_at)reject('已归档选品资料不自动更新');
  if(Number(file.size)>sourceZipLimits.compressed)reject('ZIP超过100MB');
  const stream=(await fetchFile({fileId:file.id,mimeType:file.mimeType})).stream,chunks=[];let length=0;
  for await(const chunk of stream){length+=chunk.length;if(length>sourceZipLimits.compressed)reject('ZIP超过100MB');chunks.push(Buffer.from(chunk));}
  const bytes=Buffer.concat(chunks),digest=hash(bytes);
  if(previous?.selection_workspace?.sourceMaterialVersions?.some(v=>v.fileId===file.id&&v.sha256===digest))return {state:'duplicate',files:0};
  const inspected=await inspectSelectionZip(bytes),c=await pool.connect();
  try{
   await c.query('BEGIN');const row=(await c.query('SELECT * FROM product_opportunities WHERE id=$1 FOR UPDATE',[selectionId])).rows[0];
   const ws=row?.selection_workspace;
   if(!ws||ws.pool?.source?.key!==sourceKey||row.created_by_person_id!==actor)reject('ZIP来源或选品人员不匹配');
   if(row.archived_at)reject('已归档选品资料不自动更新');
   ws.sourceMaterialVersions ||= [];
   if(ws.sourceMaterialVersions.some(v=>v.fileId===file.id&&v.sha256===digest)){await c.query('COMMIT');return {state:'duplicate',files:0};}
   const existing=(await c.query('SELECT id,sha256 FROM selection_workspace_assets WHERE selection_id=$1',[selectionId])).rows;
   const byHash=new Map(existing.map(a=>[a.sha256,a.id]));
   const auxiliary=new Set(ws.auxiliaryAssetIds||[]),original=new Set(ws.pool.originalAssetIds||[]);
   const manifest=[];let position=Number((await c.query('SELECT coalesce(max(position),-1) n FROM selection_workspace_assets WHERE selection_id=$1',[selectionId])).rows[0].n)+1;
   for(const f of [...inspected.files,{name:file.name,bytes,sha256:digest,mime:'application/zip',role:'source_archive',image:false}]){
    let id=byHash.get(f.sha256);const isNew=!id;
    if(isNew){id=randomUUID();await c.query('INSERT INTO selection_workspace_assets(id,selection_id,filename,content_type,bytes,sha256,position) VALUES($1,$2,$3,$4,$5,$6,$7)',[id,selectionId,f.name,f.mime,f.bytes,f.sha256,position++]);byHash.set(f.sha256,id);
     // Source images use the original image view; other original files remain downloadable auxiliary evidence.
     if(f.image&&f.role==='source_main_image')original.add(id);else auxiliary.add(id);
    }
    manifest.push({assetId:id,path:f.name,sha256:f.sha256,bytes:f.bytes.length,role:f.role});
   }
   ws.pool.originalAssetIds=[...original];ws.auxiliaryAssetIds=[...auxiliary];
   ws.sourceMaterialVersions.push({fileId:file.id,name:file.name,sha256:digest,modifiedTime:file.modifiedTime||null,receivedAt:new Date().toISOString(),files:manifest});
   await c.query('UPDATE product_opportunities SET selection_workspace=$2,record_version=record_version+1,updated_at=now() WHERE id=$1',[selectionId,JSON.stringify(ws)]);
   await c.query("INSERT INTO selection_workspace_events(selection_id,actor_id,action,version,detail) VALUES($1,$2,'source-zip-received',$3,$4)",[selectionId,actor,row.record_version+1,{fileId:file.id,sha256:digest,files:manifest.length}]);
   await c.query('COMMIT');return {state:'received',files:manifest.length,sha256:digest};
  }catch(e){await c.query('ROLLBACK');throw e;}finally{c.release();}
 };
}
