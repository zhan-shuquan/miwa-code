// Controlled local files for isolated P1-A acceptance; never connects to ERP.
import {mkdtemp,mkdir,writeFile,readFile,readdir,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createHash} from 'node:crypto';
import sharp from 'sharp';
import {createErpProductReadCycle} from './erp-product-read-connector.mjs';
const hash=v=>createHash('sha256').update(v).digest('hex');
export async function imageProductionFileFixture(f,base){
 const root=await mkdtemp(join(tmpdir(),'aione-p1a-isolated-'));
 const codes=['TEST-P002','TEST-P004'];
 const api=async(path,body)=>{const r=await fetch(base+path,{method:'POST',headers:{'content-type':'application/json','x-aione-connector-token':'isolated-product-token'},body:JSON.stringify(body)});const value=await r.json();if(!r.ok)throw Error(value.error);return value;};
 async function put(code,name,bytes=f.png){if(!codes.includes(code)||!/^[A-Za-z0-9_-]+\.png$/.test(name))throw Error('fixture path');await mkdir(join(root,code),{recursive:true});await writeFile(join(root,code,name),bytes);}
 for(const code of codes){await put(code,code+'_01.png');await put(code,code+'_02.png');await put(code,code+'_c01.png');}
 async function scan(code){
  if(!codes.includes(code))throw Error('fixture binding unavailable');
  const folder=join(root,code),bindingId=hash(folder),assets=[];
  for(const filename of (await readdir(folder)).sort()){
   const bytes=await readFile(join(folder,filename)),meta=await sharp(bytes).metadata();
   assets.push({id:hash(bindingId+'\0'+filename),filename,sha256:hash(bytes),size:bytes.length,width:meta.width,height:meta.height,mime:'image/'+meta.format,imageType:null,skuIds:filename.endsWith('_c01.png')?[code+'-0']:[]});
  }
  return {itemCode:code,bindingId,folder,location:'local',complete:true,checkedAt:new Date().toISOString(),skus:f.raw.products.find(p=>p.itemCode===code).skus.map(s=>({id:s.itemCode,name:s.name})),assets};
 }
 const erp=async(_script,request)=>{
  if(request.action==='snapshot'){await f.refresh();return {ok:true,result:{...f.raw,capturedAt:new Date(Date.now()+1).toISOString()}};}
  // Before a production scan, the existing P0 fixture asset remains a valid representative.
  if(request.action==='image'){
   const original=f.raw.products.find(p=>p.itemCode===request.itemCode)?.assets?.find(a=>a.id===request.assetId&&a.sha256===request.sha256);
   if(original)return {ok:true,result:{base64:f.png.toString('base64'),contentType:'image/png'}};
  }
  const current=await scan(request.itemCode);
  if(request.action==='scan')return {ok:true,result:current};
  const asset=current.assets.find(a=>a.id===request.assetId&&a.sha256===request.sha256);
  if(!asset)return {ok:false,error:'version_changed'};
  const bytes=await readFile(join(root,request.itemCode,asset.filename));
  return {ok:true,result:{base64:bytes.toString('base64'),contentType:asset.mime}};
 };
 const cycle=createErpProductReadCycle({erp,api,imageProductionEnabled:true});
 return {root,put,scan,cycle,remove:async(code,name)=>{if(!codes.includes(code)||!/^TEST-P\d{3}_[A-Za-z0-9]+\.png$/.test(name))throw Error('fixture path');await rm(join(root,code,name));},close:()=>rm(root,{recursive:true,force:true})};
}
