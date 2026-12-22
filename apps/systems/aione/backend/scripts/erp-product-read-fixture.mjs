import {mountImageProduction,mountImageProductionConnector} from "../src/routes/image-production.js";
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {selectionAssignmentFixture} from './selection-assignment-fixture.mjs';
import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import express from 'express';
import sharp from 'sharp';
import {mountErpProductConnector,mountErpProductReader,createErpSelectionAccess} from '../src/routes/erp-product-read.js';
import {validateSnapshot} from '../src/services/erp-product-read-contract.js';
export async function erpProductFixture({imageProductionEnabled=false}={}){
 if(process.env.NODE_ENV==='production')throw Error('Local isolated fixture only');
 const f=await selectionAssignmentFixture({richPreview:true}),pool=f.pool;
 await pool.query(await readFile(new URL('../../../../../data-code/migrations/0217_erp_product_read_cache.sql',import.meta.url),'utf8'));
 const png=await sharp({create:{width:640,height:640,channels:3,background:'#eef4f1'}}).composite([{input:Buffer.from('<svg width="640" height="640"><rect x="180" y="150" width="280" height="330" rx="35" fill="#20765d"/><circle cx="320" cy="270" r="70" fill="#f2d8a4"/><text x="320" y="550" font-size="32" text-anchor="middle">ISOLATED SAMPLE</text></svg>')}]).png().toBuffer();
 const hash=createHash('sha256').update(png).digest('hex');
 const capturedAt=new Date().toISOString();
 const products=Array.from({length:80},(_,i)=>{
   const code='TEST-P'+String(i+1).padStart(3,'0'),owner=i%2?'86001':'86000';
   const channel=(n,platform='Rakuten')=>({id:code+'-'+platform+'-listing-'+n,platform,storeId:platform+'-shop-'+n,storeName:'【隔离】'+(n===1?'幸せ屋':'PrimeLife'),publication:n===1?'verified':'pending',verifiedAt:n===1?capturedAt:null,saleState:n===1?'active':'unknown',saleVerifiedAt:n===1?capturedAt:null,saleSource:n===1?'verified-platform-readback':null,externalId:'SYNTHETIC-'+code+'-'+n,url:n===1&&platform==='Rakuten'?'https://item.rakuten.co.jp/isolated-preview/'+code.toLowerCase()+'/':null,prices:n===1?[{sku:code+'-0',amount:i===0?0:1000+i*10,currency:'JPY'},...(i%3?[{sku:code+'-1',amount:1200+i*10,currency:'JPY'}]:[])]:[]});
   return {itemId:code,itemCode:code,name:'【隔离合成】'+(i===3?'长名称便携式多功能家居整理收纳商品用于验证多列完整信息与换行':'正式商品样例 '+(i+1)),category:i%2?'合成家居':'合成小家电',brand:i%3?'合成品牌':null,unit:'Nos',createdAt:i===4?null:capturedAt,selectionId:null,ownerMemberId:i===4?null:owner,allowedMembers:['86000',...(owner==='86001'?['86001']:[])],status:i===1?'Completed':i===3?'Failed':null,taskStatuses:[],assets:i%4===0?[]:[{id:code+'-asset',taskId:'',filename:code+'.png',imageType:'gallery',reviewStatus:'隔离样例',sha256:hash,order:0,approved:false,current:true,revision:0}],
     skus:Array.from({length:i%3+1},(_,n)=>({itemCode:code+'-'+n,parentItemCode:code,name:'合成规格 '+n,attributes:[{name:'颜色',value:n?'蓝色':'白色'}],purchasePriceCny:3.75,stock:{quantity:0,unit:'Nos',source:'ERP Bin.actual_qty'}})),purchasePriceCny:i%3===0?null:3.75,
     stock:i%3===0?null:{quantity:i===1?0:120,unit:'Nos',source:'ERP Bin.actual_qty'},channels:i%4===0?[]:i%4===1?[channel(1)]:i%4===2?[channel(1),channel(2)]:[channel(1),channel(2),channel(1,'Amazon')]};
 });
 // Locked role/layout stress cases; synthetic records never touch ERP or production.
 const role=(memberId,source,reference,visibleTo=['86000','86001'])=>({state:'verified',memberId,source,reference,visibleTo});
 for(const [index,count] of [[5,10],[7,25]]){
  const p=products[index],base=p.channels[0];
  p.channels=Array.from({length:count},(_,n)=>({...structuredClone(base),id:p.itemCode+'-channel-'+n,storeId:'synthetic-store-'+n,platform:['Rakuten','Amazon','TikTok Shop','Yahoo','Shopify','Other'][n%6],storeName:'【隔离】'+(n===0?'标准店铺完整长名称测试不替换为内部编号':'店铺 '+(n+1)),url:null}));
 }
 for(const p of products){
  p.responsibilities={images:role('86001','design-task','synthetic-image-task-'+p.itemCode),video:{state:'unassigned',reason:'隔离素材任务尚未分配'}};
  p.channels.forEach((c,n)=>{c.operationsResponsibility=role(n%2?'86001':'86000','store-master',c.storeId);c.listingResponsibility=role(n%2?'86000':'86001','listing-task','synthetic-listing-'+c.id);if(n===1)c.operationsOverride=role('86000','product-store-assignment','synthetic-specific-'+c.id);if(n===2)c.operationsResponsibility={state:'unknown',reason:'该店铺未记录运营责任'};if(n===3)c.operationsResponsibility=role('86000','store-master',c.storeId,['86000']);});
 }
 const selectionId='00000000-0000-4000-8000-000000000272';products[1].selectionId=selectionId;
 await pool.query(`INSERT INTO product_opportunities(id,title,selection_no,selection_workspace,created_by_person_id,owner_person_id)
 SELECT $1,'【隔离合成】正式商品原选品记录','test261222272',jsonb_set(selection_workspace||$2::jsonb,'{data,item_code}',to_jsonb('TEST-P002'::text)),'86002','86001' FROM product_opportunities WHERE id='assignment-test-8'`,[selectionId,{status:'submitted',confirmedBy:'86000',confirmedAt:capturedAt,erpResult:{stage:'item_created',itemCode:'TEST-P002',skuCount:2,skus:[{name:'TEST-P002-0'},{name:'TEST-P002-1'}]}}]);
 await pool.query("UPDATE discovery_selection_links SET selection_id=$1 WHERE selection_id='assignment-test-8'",[selectionId]);
 // Optional private local parameter fixture; no prices/rules copied into production data.
 if(process.env.ERP_PRODUCT_COST_SNAPSHOT){
  const targets=products.flatMap(p=>p.channels.filter(c=>c.saleState==='active').flatMap(c=>c.prices.map(price=>({p,c,price}))));
  const output=spawnSync(process.env.PYTHON||'python',[fileURLToPath(new URL('./erp-product-fixture-cost.py',import.meta.url))],{input:JSON.stringify({snapshot:process.env.ERP_PRODUCT_COST_SNAPSHOT,prices:targets.map(t=>t.price.amount)}),encoding:'utf8',maxBuffer:8*1024*1024});
  if(output.status!==0)throw Error('Isolated existing cost runner failed: '+output.stderr);
  const results=JSON.parse(output.stdout);
  targets.forEach(({p,c,price},i)=>{if(p.itemCode==='TEST-P004'||(p.itemCode==='TEST-P006'&&i%2))return;const result=results[i];(c.profitEvidence||=[]).push({source:'erp-cost-runner',storeId:c.storeId,itemCode:price.sku,salePriceJpy:price.amount,saleVerifiedAt:c.saleVerifiedAt,calculatedAt:new Date().toISOString(),ruleVersion:result.ruleVersion,parameterVersion:result.parameterVersion,result});});
 }
 let raw={schemaVersion:1,capturedAt,products};
 const directory={receivedAt:capturedAt,employees:['86000','86001','86006'].map(memberId=>({memberId,status:memberId==='86006'?'Left':'Active',loginEnabled:memberId!=='86006',businessPermissions:{collect:true,research:true,manage:memberId==='86000'}}))};
 async function refresh(){raw={...raw,capturedAt:new Date().toISOString()};directory.receivedAt=raw.capturedAt;await pool.query("UPDATE erp_product_read_state SET snapshot=$1,received_at=now(),heartbeat_at=now(),connection_state='online' WHERE id=true",[validateSnapshot(raw)]);}
 await refresh();
 const router=express.Router();const tx=async fn=>{const c=await pool.connect();try{await c.query('BEGIN');const r=await fn(c);await c.query('COMMIT');return r;}catch(e){await c.query('ROLLBACK');throw e;}finally{c.release();}};
 mountErpProductConnector(router,{pool,tx,integration:(req,res,next)=>req.headers['x-aione-connector-token']==='isolated-product-token'?next():res.sendStatus(401)});
 if(imageProductionEnabled){
  await pool.query(await readFile(new URL('../../../../../data-code/migrations/0218_image_production.sql',import.meta.url),'utf8'));
  mountImageProductionConnector(router,{pool,tx,config:async()=>directory,integration:(req,res,next)=>req.headers['x-aione-connector-token']==='isolated-product-token'?next():res.sendStatus(401)});
  mountImageProduction(router,{pool,tx,person:req=>req.aioneIdentity.personId,config:async()=>directory});
 }
 mountErpProductReader(router,{pool,tx,imageProductionEnabled,person:req=>req.aioneIdentity.personId,config:async()=>directory,selectionAccess:createErpSelectionAccess({pool,person:req=>req.aioneIdentity.personId,config:async key=>(await pool.query('SELECT value FROM selection_workspace_config WHERE key=$1',[key])).rows[0]?.value})});
 f.app.use('/api/v1/selection-workspace',router);
 f.app.use((e,_req,res,_next)=>res.status(e.statusCode||e.status||500).json({error:e.message}));
 // Only existing queued fixture transports are completed. Same 128-row cap and TTL as runtime.
 async function images(){await pool.query("UPDATE erp_product_read_transport SET status='ready',bytes=$1,content_type='image/png',content_hash=$2 WHERE status='queued'",[png,hash]);}
 return {...f,pool,raw,directory,refresh,images,png};
}
