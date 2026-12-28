// Isolated development fixture: real AIONE routes, database and connector lane, with an
// in-memory stand-in for ERP's bridge replies. It reaches no ERP, AI or Rakuten service.
import express from 'express';
import sharp from 'sharp';
import {createHash} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {createListingFlowCycle} from './erp-listing-flow-connector.mjs';

const digest=b=>createHash('sha256').update(b).digest('hex');
const draw=text=>sharp(Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="600" height="600"><rect width="600" height="600" fill="#eef1ec"/><rect x="150" y="150" width="300" height="300" rx="30" fill="#8fb3a4"/><text x="300" y="540" font-size="34" text-anchor="middle" fill="#1c2421">TEST ${text}</text></svg>`)).jpeg().toBuffer();

export function standInErp({autoPublish=true}={}){
  const items=new Map(),originals=new Map(),calls=[];let serial=0;
  const card=async(e,slot,type,extra={})=>{
    const bytes=await draw(slot),asset='asset'+(++serial),old=e.cards.find(c=>c.slot===slot);
    const c={slot,type,subtype:'',topic:'',filename:e.itemCode+'_'+slot+'.jpg',asset,sha256:digest(bytes),bytes,review:'待审核',approved:false,current:true,manual:false,sku:null,...old&&{subtype:old.subtype,topic:old.topic,sku:old.sku},...extra};
    c.versions=[{asset,sha256:c.sha256,at:'2026-12-28 10:00:00'},...(old?.versions||[])];
    c.revisable=!!e.design;c.renamable=c.type==='sku';c.option=c.type==='sku'?extra.option??old?.option??e.skus.find(k=>k.name===c.sku)?.label??'':null;c.stale=false;c.sources=old?.sources||e.sources;
    if(old)e.cards[e.cards.indexOf(old)]=c;else e.cards.push(c);
    e.listing.confirmed=false;return c;
  };
  const add=(itemCode,selectionId,{price=1980}={})=>items.set(itemCode,{selectionId,itemCode,itemName:'【合成验收】'+itemCode,group:'合成验收分类',sources:[],hasVariants:true,modified:'m1',sourceUrl:'',folder:'',design:null,designReady:[],cards:[],pending:0,failures:[],
    detailTypes:['核心卖点图','尺寸图'],handoff:{status:null,error:'',ready:false},copy:{title:'',catch_copy:'',pc_description:'',mobile_description:'',sales_description:''},genre:'',attributes:[],price,
    skus:['ブルー','ピンク'].map((label,n)=>({name:itemCode+'-'+(n+1),label,price,modified:'s1',supplierSku:'9'+n,size:'ネコポス',attributes:{Colour:label}})),
    listing:{autoPublish,store:'test-store',storeLabel:'测试店铺',task:null,status:null,url:null,confirmed:false,publishAuthorized:false}});
  const run={
    design_start:async e=>{e.design={status:'制作中',message:'按白底、SKU、主图、详情顺序自动制作',missing:[],warnings:[],planned:5,materials:{sources:6,references:0,skus:2},supplement:'',images:[]};return '已开始';},
    image_upload:async(e,p)=>{
      if(p.replaces){const c=e.cards.find(c=>c.asset===p.replaces);if(!c)throw Error('图片已有新版本，请刷新后重试');await card(e,c.slot,c.type,{manual:true,...(p.label?{option:p.label}:{})});if(p.label)e.skus.find(k=>k.name===c.sku).label=p.label;}
      else await card(e,p.imageType==='white'?'ma':p.imageType==='sku'?'c'+String(9-e.cards.length).padStart(2,'0'):String(20+e.cards.length),p.imageType,{manual:true,sku:p.sku||null});
      return '图片已接收，等待确认';},
    design_remake:async(e,p)=>{await card(e,p.slot,e.cards.find(c=>c.slot===p.slot).type);return '已安排重做此图片';},
    image_revise:async(e,p)=>{for(const i of p.items){const c=e.cards.find(c=>c.asset===i.asset);if(!c)throw Error('图片已有新版本，请刷新后重试');if(i.label)e.skus.find(k=>k.name===c.sku).label=i.label;await card(e,c.slot,c.type,i.label?{option:i.label}:{});}return '已安排按要求重做';},
    option_rename:async(e,p)=>{const c=e.cards.find(c=>c.asset===p.asset);c.option=e.skus.find(k=>k.name===c.sku).label=p.label;c.stale=!c.manual;return '规格名已修改';},
    save_attributes:async(e,p)=>{for(const w of p.rows)e.attributes.find(a=>a.row===w.row).value=w.value;e.modified='m'+(++serial);return '属性已保存';},
    image_review:async(e,p)=>{e.cards.find(c=>c.asset===p.asset).review=p.status;return '已记录';},
    folder_list:async e=>({message:'找到 1 张成品图片',folder:'/products/'+e.itemCode,files:[{name:e.itemCode+'_01.jpg',kind:'gallery',sha256:'a'.repeat(64),width:1000,height:1000}]}),
    folder_import:async(e,p)=>{for(const f of p.files)await card(e,'01',f.imageType,{manual:true});return '已接收';},
    confirm_images:async(e,p)=>{
      if(e.cards.some(c=>c.stale))throw Error('图片与规格名不一致');
      if(JSON.stringify(p.images)!==JSON.stringify(e.cards.map(c=>({asset:c.asset,sha256:c.sha256}))))throw Error('图片已有更新，请刷新后重新确认整套成果');
      e.cards.forEach(c=>{c.approved=true;c.review='审核通过';});e.handoff={status:'待上架',error:'',ready:true};
      Object.assign(e.listing,{confirmed:true,publishAuthorized:false,task:'task-'+e.itemCode,status:'Queued',message:'等待原上架Worker'});return '成果已确认';},
    save_copy:async(e,p)=>{if(p.modified!==e.modified)throw Error('商品资料已更新，请刷新后再修改');Object.assign(e.copy,p.copy);e.modified='m'+(++serial);return '文案已保存到ERP';},
    save_prices:async(e,p)=>{for(const r of p.rows)e.skus.find(k=>k.name===r.name).price=r.price;e.price=p.rows[0].price;return '已保存';},
    recheck:async e=>{e.listing.status='Queued';return '已从原任务继续';},
    design_pause:async e=>{e.design.status='已暂停';return '已暂停后续制作';},
    publish:async(e,p)=>{
      if(!e.listing.confirmed||p.store!==e.listing.store||e.listing.status!=='Prepared'&&!e.listing.publishAuthorized)throw Error('上架资料预检尚未通过');
      Object.assign(e.listing,{publishAuthorized:true,status:'Publishing',platformStatus:'Running',uploaded:2,uploadTotal:5});return '已提交楽天上架';},
  };
  /** Advance ERP's background workers by one step. */
  async function work(){
    for(const e of items.values()){
      if(!e.sources.length){const bytes=await draw('SOURCE'),asset='src-'+e.itemCode;e.sources.push({asset,sha256:digest(bytes)});originals.set(asset,bytes);}
      const l=e.listing;
      if(e.design?.status==='制作中'){
        for(const [slot,type,extra] of [['ma','white'],['c01','sku',{sku:e.itemCode+'-1'}],['c02','sku',{sku:e.itemCode+'-2'}],['01','main'],['02','detail',{subtype:'核心卖点图'}]])await card(e,slot,type,extra);
        e.design.status='待审核';e.design.images=e.cards.map(c=>({slot:c.slot,shot:c.type,state:'done',reason:''}));
      }else if(l.status==='Queued'){
        e.copy=Object.fromEntries(Object.entries({title:'折りたたみ シリコン ボトル',catch_copy:'軽くて持ち運び便利',pc_description:'<p>軽量で折りたためます。</p>',mobile_description:'<p>軽量で折りたためます。</p>',sales_description:'<p>旅行や通勤に。</p>'}).map(([k,v])=>[k,e.copy[k]||v]));
        e.genre='100000';if(!e.attributes.length)e.attributes=[{row:'a1',name:'素材',value:'シリコン',sku:'',required:true,options:[],unit:''},{row:'a2',name:'代表カラー',value:'',sku:'',required:true,options:['ブルー','ピンク'],unit:''}];
        Object.assign(l,{status:'Prepared',message:'发布前检查通过',plan:{title:e.copy.title,genreId:e.genre,images:e.cards.length,quantity:10,warnings:[],pcHtml:e.copy.pc_description,mobileHtml:e.copy.mobile_description,salesHtml:e.copy.sales_description,
          variants:e.skus.map(k=>({id:k.name,number:e.itemCode+'-'+k.label+'-ボトル',price:k.price,selectors:{Key0:k.label},shipping:'1'}))}});
      }else if(l.status==='Publishing')Object.assign(l,{status:'Succeeded',platformStatus:'Succeeded',verified:true,itemVerified:true,inventoryVerified:true,url:'https://item.example.invalid/test-store/'+e.itemCode+'/',syncedAt:'2026-12-28 11:00:00'});
    }
  }
  const bridge=async(_script,input)=>{
    calls.push(input);
    if(input.action==='state')return {status:'succeeded',result:{items:input.items.map(i=>items.has(i.itemCode)?{...i,state:JSON.parse(JSON.stringify(items.get(i.itemCode),(k,v)=>k==='bytes'?undefined:v))}:{...i,error:'ERP没有此货号的正式商品'})}};
    if(input.action==='image'){
      for(const e of items.values())for(const c of e.cards)if(c.asset===input.assetId&&c.sha256===input.sha256)return {status:'succeeded',result:{base64:c.bytes.toString('base64'),sha256:digest(c.bytes)}};
      const source=originals.get(input.assetId);if(source)return {status:'succeeded',result:{base64:source.toString('base64'),sha256:digest(source)}};
      return {status:'failed',result:{message:'图片版本已变化'}};
    }
    const e=items.get(input.itemCode);
    if(!e||e.selectionId!==input.selectionId)return {status:'failed',result:{message:'ERP商品与此选品记录不对应，未执行'}};
    try{const r=await run[input.kind](e,input.payload);return {status:'succeeded',result:typeof r==='string'?{message:r}:r};}
    catch(error){return {status:'failed',result:{message:error.message}};}
  };
  return {items,calls,add,work,bridge};
}

const SAMPLES=[1,2,3].map(n=>({row:'assignment-test-'+n,code:'TEST000'+n}));
/** `erp` answers bridge calls; `products` are the records placed at the picture step. */
export async function listingFixture({port=0,erp=standInErp(),products=SAMPLES}={}){
  Object.assign(process.env,{AIONE_LISTING_FLOW_ENABLED:'true',AIONE_WORK_HOME_V11_ENABLED:'true'});
  const {selectionAssignmentFixture}=await import('./selection-assignment-fixture.mjs');
  const connectorToken='isolated-listing-connector',f=await selectionAssignmentFixture({connectorToken,richPreview:true});
  await f.pool.query((await readFile(new URL('../../../../../data-code/migrations/0219_listing_flow.sql',import.meta.url),'utf8')));
  for(const {row,code,id=row,title=null} of products){
    await f.pool.query(`UPDATE product_opportunities SET owner_person_id='86001',title=COALESCE($4,title),selection_workspace=selection_workspace||$2::jsonb||jsonb_build_object('data',selection_workspace->'data'||jsonb_build_object('item_code',$3::text)||$5::jsonb) WHERE id=$1`,
      [row,JSON.stringify({status:'submitted',pool:{origin:'public',state:'claimed'},erpResult:{stage:'item_created',itemCode:code,selectionId:id}}),code,title,JSON.stringify(title?{item_name:title,sourceUrl:''}:{'custom_单个采购价':18.5,'custom_实际售价':1980})]);
    // A real record keeps its own identity: ERP refuses commands from any other selection.
    if(id!==row){await f.pool.query('DELETE FROM selection_workspace_assets WHERE selection_id=$1',[row]);await f.pool.query('UPDATE product_opportunities SET id=$2 WHERE id=$1',[row,id]);}
    erp.add?.(code,id);
  }
  const root=fileURLToPath(new URL('../../',import.meta.url)),app=express();
  app.get('/__preview/identity',(_q,res)=>res.json({personId:'86001',subjectId:'86001',subjectType:'person',displayName:'合成员工86001',canonicalIdentitySource:'isolated_test'}));
  app.get('/',async(_q,res)=>res.cookie('selection_test_person','86001').type('html').send((await readFile(root+'index.html','utf8')).replace('<head>','<head><script>window.AIONE_SELECTION_PREVIEW=true;</script>')));
  for(const dir of ['js','css','components','pages','assets','fonts','images','preview'])app.use('/'+dir,express.static(root+dir));
  app.use(f.app);
  const server=await new Promise(ok=>{const s=app.listen(port,'127.0.0.1',()=>ok(s));}),base='http://127.0.0.1:'+server.address().port;
  const api=async(path,body,binary)=>{
    const r=await fetch(base+'/api/v1/selection-workspace'+path,{method:body===undefined?'GET':'POST',headers:{'Content-Type':'application/json','x-aione-connector-token':connectorToken},...(body===undefined?{}:{body:JSON.stringify(body)})});
    if(!r.ok)throw Object.assign(Error(await r.text()),{status:r.status});
    return binary?Buffer.from(await r.arrayBuffer()):r.json();
  };
  const person=(id='86001')=>async(path,method='GET',body)=>{
    const r=await fetch(base+'/api/v1/selection-workspace'+path,{method,headers:{'Content-Type':'application/json','x-test-person':id},...(body?{body:JSON.stringify(body)}:{})});
    return {status:r.status,body:await r.json()};
  };
  return {...f,erp,base,person,connectorApi:api,cycle:createListingFlowCycle({erp:(...a)=>erp.bridge(...a),api}),
    close:async()=>{server.closeAllConnections();await new Promise(r=>server.close(r));await f.close();}};
}
if(process.argv[1]===fileURLToPath(import.meta.url)&&process.argv.includes('--preview')){
  const f=await listingFixture({port:8790});
  console.log(`ISOLATED preview ${f.base}/#/work?listing= ; synthetic products and a stand-in ERP, no AI or Rakuten connection`);
  const lane=setInterval(()=>void f.cycle(),1500),workers=setInterval(()=>void f.erp.work(),9000);
  for(const signal of ['SIGINT','SIGTERM'])process.on(signal,async()=>{clearInterval(lane);clearInterval(workers);await f.close();process.exit(0);});
}
