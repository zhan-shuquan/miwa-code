import {readFile} from 'node:fs/promises';
import {join} from 'node:path';
import {productDirectory,saveProductFiles,digest} from './product-file-store.mjs';
export async function preserveReportManifest(files,folder,selectionId){
 const target=files.find(f=>f.name==='aione-manifest.json');if(!target)return;
 let old;try{old=JSON.parse(await readFile(join(folder,'aione-manifest.json')));}catch(e){if(e.code==='ENOENT')return;throw e;}
 if(old.selectionId!==selectionId)throw Error('商品目录关联不一致');const reports=(old.assets||[]).filter(a=>a.role==='report');if(!reports.length)return;
 const next=JSON.parse(target.bytes);for(const entry of reports)if(!next.assets.some(a=>a.name===entry.name))next.assets.push(entry);
 target.bytes=Buffer.from(JSON.stringify(next,null,2));target.sha256=digest(target.bytes);
}
export async function appendProductReport(command,config,{api,erp}){
 const p=command.payload;if(p.assets?.length!==1)throw Error('报告任务必须包含一个PDF');const asset=p.assets[0];
 if(asset.role!=='report'||asset.content_type!=='application/pdf'||!asset.filename.endsWith('.pdf'))throw Error('报告文件契约无效');
 const folder=await productDirectory(config,p.data.item_code,config.prefix);let original;
 try{original=await readFile(join(folder,'aione-manifest.json'));}catch(e){if(e.code==='ENOENT')throw Error('商品资料尚未生成，报告保留并等待重试');throw e;}
 const manifest=JSON.parse(original);if(manifest.selectionId!==p.selectionId)throw Error('报告与商品目录关联不一致');
 const bytes=await api('/connector/commands/'+command.id+'/assets/'+asset.id,undefined,true);if(digest(bytes)!==asset.sha256||bytes.toString('ascii',0,5)!=='%PDF-')throw Error('报告内容校验失败');
 const entry={name:asset.filename,role:'report',sha256:asset.sha256,purpose:p.reportKind==='sample'?'sample-testing':'market-research'};
 const previous=manifest.assets.find(a=>a.name===entry.name);if(previous&&previous.sha256!==entry.sha256)throw Error('历史报告不可覆盖');if(!previous)manifest.assets.push(entry);
 const manifestBytes=Buffer.from(JSON.stringify(manifest,null,2));const result=await saveProductFiles(config,{selectionId:p.selectionId,code:p.data.item_code,prefix:config.prefix,status:p.status,version:Math.max(Number(p.version),Number(manifest.version)),reservationVerified:config.reservationVerified,files:[{...entry,bytes},{name:'aione-manifest.json',role:'manifest',bytes:manifestBytes,sha256:digest(manifestBytes),expectedSha256:digest(original)}]});
 if(result.state!=='saved')return {status:'failed',result};const ack=await erp('erp-selection-product-files.py',{action:'acknowledge',payload:p,result});return ack.status==='succeeded'?{status:'succeeded',result:{...result,erpVerified:ack.result.verified}}:{status:'failed',result:{...result,state:'verification_failed',message:ack.result.message}};
}
