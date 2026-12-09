import {createHash} from 'node:crypto';
import {imageDerivative} from './selection-image-preview.js';
import {uploadPolicy} from './selection-upload-policy.js';
import {findDuplicate,registerKeys} from './selection-pool-service.js';
import {fail} from './selection-workspace-contract.js';
import { randomUUID } from "node:crypto";
// Shared asset persistence. Caller validates bytes, permissions and owns the transaction.
export async function storeSelectionAsset(c, selectionId, image, position) {
  return (await c.query(
    "INSERT INTO selection_workspace_assets(id,selection_id,filename,content_type,bytes,sha256,position) VALUES($1,$2,$3,$4,$5,$6,$7) ON CONFLICT(selection_id,sha256) DO UPDATE SET sha256=EXCLUDED.sha256 RETURNING id",
    [randomUUID(), selectionId, image.filename, image.contentType, image.bytes, image.sha256, position],
  )).rows[0].id;
}

// Embedded official-export images are additive; existing asset uses are preserved.
export async function appendImportedProductImages(c,record,images=[]){
 const ids=[];
 for(const image of images){
  const bytes=Buffer.from(image.base64||'','base64');
  if(!bytes.length||bytes.length>uploadPolicy.maxBytes)fail('导入图片为空或超过限制');
  const sha256=createHash('sha256').update(bytes).digest('hex');
  const existing=(await c.query('SELECT id FROM selection_workspace_assets WHERE selection_id=$1 AND sha256=$2',[record.id,sha256])).rows[0];
  if(existing){ids.push(existing.id);continue;}
  const contentType=bytes.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10]))?'image/png':bytes[0]===255&&bytes[1]===216&&bytes[2]===255?'image/jpeg':bytes.toString('ascii',0,4)==='RIFF'&&bytes.toString('ascii',8,12)==='WEBP'?'image/webp':null;
  if(!contentType)fail('导入图片格式无效');
  await imageDerivative({bytes,sha256},'preview');await imageDerivative({bytes,sha256},'thumbnail');
  if(await findDuplicate(c,['image:'+sha256],record.id))fail('其他选品已有相同商品图片，请核对目标',409);
  await registerKeys(c,['image:'+sha256],record.id);
  const position=Number((await c.query('SELECT count(*) n FROM selection_workspace_assets WHERE selection_id=$1',[record.id])).rows[0].n);
  ids.push(await storeSelectionAsset(c,record.id,{filename:String(image.filename||'imported-image').replace(/[\\/]/g,'_').slice(0,200),contentType,bytes,sha256},position));
 }
 return ids;
}
