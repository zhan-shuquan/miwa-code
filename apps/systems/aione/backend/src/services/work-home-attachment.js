import {createHash} from 'node:crypto';
import {uploadGcsObjectIfAbsent,readGcsObject} from '../integrations/google-cloud-storage-client.js';
import {workError,fullText} from './work-home-manual.js';
const hash=b=>createHash('sha256').update(b).digest('hex');
const limit=1024*1024;
let isolatedStorage;
export function setWorkAttachmentTestStorage(storage){isolatedStorage=storage;}
function storage(){
  if(isolatedStorage)return isolatedStorage;
  const bucketName=process.env.AIONE_WORK_ATTACHMENT_BUCKET;
  if(!bucketName)throw workError('私有工作附件存储尚未配置，原文件未保存；请先使用Drive原始链接。',503);
  return {
    put:async(objectName,buffer)=>uploadGcsObjectIfAbsent({bucketName,objectName,buffer,contentType:'application/octet-stream'}),
    get:async(objectName)=>(await readGcsObject({bucketName,objectName})).bytes
  };
}
export function parseAttachment(a){
  if(a===undefined)return null;
  const name=fullText(a?.name,512);
  if(!name.trim()||/[\\/\u0000-\u001f]/.test(name))throw workError('附件名称无效');
  if(typeof a.base64!=='string'||a.base64.length>Math.ceil(limit/3)*4)throw workError('单个原文件上限1 MiB，较大文件请保存到Drive并添加链接。',413);
  const bytes=Buffer.from(a.base64,'base64');
  if(!bytes.length||bytes.length>limit||bytes.toString('base64')!==a.base64)throw workError('附件数据无效或超过上限',413);
  const mimeType=typeof a.mimeType==='string'&&/^[a-z0-9.+-]+\/[a-z0-9.+-]+$/i.test(a.mimeType)?a.mimeType:'application/octet-stream';
  return {bytes,name,mimeType,size:bytes.length,sha256:hash(bytes)};
}
const objectPath=(workId,evidenceId,sha)=>'work-home/'+hash(workId)+'/'+hash(evidenceId)+'/'+sha;
export async function saveAttachment(workId,evidenceId,a){
  if(!a)return null;
  const {bytes,...meta}=a, key=objectPath(workId,evidenceId,meta.sha256);
  const store=storage();
  await store.put(key,bytes);
  const verify=await store.get(key);
  if(hash(verify)!==meta.sha256)throw workError('附件校验失败，未保存工作记录',502);
  return meta;
}
export async function loadAttachment(workId,evidenceId,a){
  if(!a||!/^\w{64}$/.test(a.sha256))throw workError('附件不存在',404);
  const bytes=await storage().get(objectPath(workId,evidenceId,a.sha256));
  if(bytes.length!==a.size||hash(bytes)!==a.sha256)throw workError('原始附件校验失败',502);
  return {...a,base64:bytes.toString('base64')};
}
