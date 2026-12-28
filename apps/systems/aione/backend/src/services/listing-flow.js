import {createHash} from 'node:crypto';
import {selectionStage} from './selection-workflow.js';
import {fail} from './selection-workspace-contract.js';

// Steps of the confirmed listing prototype. The view is computed from ERP and selection
// facts on every read; AIONE never stores a second listing status.
export const STEPS=['整理商品资料','商品筛选','寻找同款','选品分析','商品建档','SKU及定价确认','美工制作','图片确认','商品文案','商品上架','结果验证'];
export const IMAGE_TYPES=['white','sku','main','detail'];
export const REVIEW=['待审核','审核通过','需要修改'];
const DESIGN_RUNNING=['等待检查','识别资料','制作中'];
const LISTING_RUNNING=['Queued','Preparing','Analyzing','Publishing'];
const step=(index,state,label,detail='')=>({index,step:STEPS[index]||'上市完成',state,label,detail});

/** state: you (employee acts) / sys (running) / bad (needs correction) / ok (finished) / mute */
export function listingStage(record,flow={}){
  if(record.archived_at)return step(0,'mute','已归档');
  const s=selectionStage(record),ws=record.selection_workspace||{};
  if(s.code==='archived')return step(0,'mute','已归档');
  if(s.code==='no_source')return step(2,'mute','暂无合适货源');
  if(s.code==='unclaimed')return step(1,'you','等你认领');
  if(['need_source','source_found'].includes(s.code))return step(2,'you',s.code==='need_source'?'待找货源':'等你确认货源');
  if(s.code==='entering')return step(3,'you','资料录入中');
  if(s.code==='await_confirmation')return ws.status==='number_pending'?step(4,'sys','正在取得正式货号'):step(3,'you','等你确认选品');
  if(s.code==='confirmed')return record.erp_job_status&&['failed','conflict'].includes(record.erp_job_status)
    ?step(4,'bad','建档异常',ws.erpResult?.message||''):step(4,'you','等你提交建档');
  if(s.code==='erp_processing')return step(4,'sys','ERP建档中');
  const e=flow.state;
  if(!e)return step(5,'sys','正在读取ERP商品');
  if(!e.itemCode)return step(5,'bad','ERP商品读取异常',e.readError);
  const l=e.listing||{},d=e.design;
  if(l.verified)return step(STEPS.length,'ok','上市完成');
  if(l.held)return step(10,'bad','发布结果待核实',l.message);
  if(l.publishAuthorized&&l.confirmed){
    if(l.status==='Publishing'||['Pending','Running'].includes(l.platformStatus))return step(l.itemVerified?10:9,'sys','正在上架并核实结果',l.message);
    if(LISTING_RUNNING.includes(l.status))return step(9,'sys','正在上架',l.message);
    if(l.status==='Retry')return step(9,'sys','等待自动重试',l.message);
    return step(9,'bad','上架异常',l.missing||l.message||l.validation||'');
  }
  if(l.verified===false&&['Pending','Running'].includes(l.platformStatus))return step(9,'sys','正在上架',l.message);
  if(l.confirmed){
    if(l.status==='Prepared')return step(9,'you','预检通过，等你上架',l.message);
    if(LISTING_RUNNING.includes(l.status)||l.status==='Retry')return step(8,'sys','正在生成上架资料',l.message);
    return step(8,'bad','上架资料待补齐',l.missing||l.message||'');
  }
  if(!e.skus?.length||e.skus.some(k=>!(k.price>0)))return step(5,'you','等你确认售价');
  if(d&&DESIGN_RUNNING.includes(d.status))return step(6,'sys','AI美工制作中',d.message);
  if(e.pending)return step(6,'sys','图片制作中');
  if(d?.status==='已暂停')return step(6,'mute','AI美工已暂停',d.message);
  if(d&&d.status==='制作异常')return step(6,'bad','美工异常',d.message);
  if(d&&['待补充资料','资料读取异常','待启动'].includes(d.status))return step(6,'you','待补素材',[...d.missing,d.message].filter(Boolean).join('；'));
  if(e.handoff?.error&&e.cards.length)return step(7,'bad','成果交接异常',e.handoff.error);
  if(e.cards?.length)return step(7,'you','等你确认图片');
  return step(6,'you','等你开始美工');
}

/** Refresh quickly only while something is moving, so a finished catalogue stays quiet. */
export function nextPollSeconds(stage){
  if(stage.state==='ok')return 6*3600;
  return stage.state==='sys'?15:300;
}

const text=(v,max,name)=>{if(typeof v!=='string'||v.length>max)fail(name+'无效');return v;};
const asset=v=>{if(typeof v!=='string'||!/^[\w-]{1,140}$/.test(v))fail('图片标识无效');return v;};
const sha=v=>{if(!/^[a-f0-9]{64}$/.test(v||''))fail('图片版本无效');return v;};
const optionName=v=>{const label=v===undefined?'':text(v,32,'日文规格名').trim();if(/[\r\n]/.test(label))fail('规格名只能填写一行');return label?{label}:{};};
function newImage(p){
  if(!IMAGE_TYPES.includes(p.imageType))fail('请选择图片用途');
  return {imageType:p.imageType,...(p.subtype?{subtype:text(p.subtype,60,'详情用途')}:{}),...(p.sku?{sku:text(p.sku,140,'SKU')}:{}),...(p.label?{label:text(p.label,200,'日文规格名')}:{})};
}
// Accept only the fields each ERP entry point needs; nothing else reaches the bridge.
const PAYLOADS={
  design_start:p=>p.supplement===undefined?{}:{supplement:text(p.supplement,20000,'补充资料')},
  design_pause:()=>({}),
  design_remake:p=>{if(!/^(?:\d{2}|c\d{2}|ma)$/.test(p.slot||''))fail('图片位置无效');return {slot:p.slot};},
  // Remake named pictures with a stated correction and, for a SKU picture, a new option name.
  image_revise:p=>{
    if(!Array.isArray(p.items)||!p.items.length||p.items.length>5)fail('每次请选择1至5张图片修改');
    if(new Set(p.items.map(i=>i.asset)).size!==p.items.length)fail('同一张图片不能重复提交');
    return {items:p.items.map(i=>{
      const instruction=text(i.instruction,500,'修改要求').trim();if(instruction.length<5)fail('请写明要修改什么（5至500字）');
      return {asset:asset(i.asset),instruction,...optionName(i.label)};
    })};
  },
  option_rename:p=>{const label=optionName(p.label);if(!label.label)fail('请填写日文规格名');return {asset:asset(p.asset),...label};},
  save_attributes:p=>{
    if(!Array.isArray(p.rows)||!p.rows.length||p.rows.length>200)fail('没有要保存的商品属性');
    return {modified:text(p.modified,40,'商品版本'),rows:p.rows.map(r=>({row:text(r.row,140,'属性'),value:text(r.value,500,'属性值').trim()}))};
  },
  image_upload:p=>p.replaces?{replaces:asset(p.replaces),...optionName(p.label)}:newImage(p),
  folder_list:()=>({}),
  folder_import:p=>{
    if(!Array.isArray(p.files)||!p.files.length||p.files.length>120)fail('请选择要接收的图片');
    return {files:p.files.map(f=>({name:text(f.name,200,'文件名'),sha256:sha(f.sha256),...newImage(f)}))};
  },
  image_review:p=>{if(!REVIEW.includes(p.status))fail('审核状态无效');return {asset:asset(p.asset),status:p.status};},
  image_restore:p=>({asset:asset(p.asset),previous:asset(p.previous)}),
  confirm_images:p=>{
    if(!Array.isArray(p.images)||!p.images.length||p.images.length>140)fail('没有可确认的图片');
    return {images:p.images.map(r=>({asset:asset(r.asset),sha256:sha(r.sha256)}))};
  },
  save_copy:p=>{
    const keys=['title','catch_copy','pc_description','mobile_description','sales_description'];
    const copy=Object.fromEntries(keys.filter(k=>p.copy?.[k]!==undefined).map(k=>[k,text(p.copy[k],10000,'文案')]));
    if(!Object.keys(copy).length)fail('没有要保存的文案');
    return {modified:text(p.modified,40,'商品版本'),copy};
  },
  save_prices:p=>{
    if(!Array.isArray(p.rows)||!p.rows.length||p.rows.length>400)fail('没有要保存的售价');
    return {modified:text(p.modified,40,'商品版本'),rows:p.rows.map(r=>{
      const price=Number(r.price);if(!Number.isInteger(price)||price<1||price>9999999)fail('售价须为正整数日元');
      return {name:text(r.name,140,'SKU'),modified:text(r.modified,40,'SKU版本'),price};
    })};
  },
  recheck:()=>({}),
  publish:p=>({store:text(p.store,140,'目标店铺')}),
};
export function commandPayload(kind,payload={}){
  if(!Object.hasOwn(PAYLOADS,kind))fail('不支持的操作');
  if(!payload||typeof payload!=='object'||Array.isArray(payload))fail('操作内容无效');
  return PAYLOADS[kind](payload);
}

const LABELS={design_start:'启动AI美工',design_pause:'暂停AI美工',design_remake:'重新生成图片',image_revise:'按要求重新生成图片',option_rename:'修改日文规格名',save_attributes:'填写楽天商品属性',image_upload:'提交人工图片',folder_import:'接收文件夹成品',
  image_review:'审核图片',image_restore:'恢复图片版本',confirm_images:'确认美工成果',save_copy:'修改上架文案',save_prices:'确认SKU售价',recheck:'重新预检上架资料',publish:'提交楽天上架'};
export const commandLabel=kind=>LABELS[kind]||kind;

/** Employee-supplied facts shown to shoppers. Values are kept exactly as written. */
export function factRows(rows){
  if(!Array.isArray(rows)||rows.length>30)fail('商品资料无效');
  const out=rows.map(r=>({label:text(r?.label,40,'资料名称').trim(),value:text(r?.value,500,'资料内容').trim()})).filter(r=>r.label&&r.value);
  if(new Set(out.map(r=>r.label)).size!==out.length)fail('资料名称不能重复');
  return out;
}

const evidenceId=(...parts)=>'listing-work:'+createHash('sha256').update(parts.join('\0')).digest('hex');
export async function recordListingWork(c,record,{action,key,personId=null,result='completed',summary,uri=null,detail={}}){
  await c.query(`INSERT INTO work_evidence(id,person_id,related_object_type,related_object_id,evidence_type,action_code,result_code,summary,evidence_uri,payload,work_item_id)
    VALUES($1,$2,'product_opportunity',$3,'business_operation',$4,$5,$6,$7,$8,(SELECT id FROM work_items WHERE id=$9)) ON CONFLICT(id) DO NOTHING`,
  [evidenceId(record.id,action,key),personId,record.id,'listing-'+action,result,summary,uri,
    JSON.stringify({selectionNo:record.selection_no,itemCode:record.selection_workspace?.data?.item_code||null,actorKind:personId?'human':'system',timeZone:'Asia/Tokyo',result:detail}),
    'product-listing:'+record.id]);
}

const PILOT_KEY='listing-pilot';
/** Products whose pictures stay as they are: viewable, but no listing command is accepted. */
export const listingHeld=(itemCode,env=process.env)=>String(env.AIONE_LISTING_FLOW_HOLD||'').split(',').map(v=>v.trim()).filter(Boolean).includes(itemCode);
/** First live run: the first product an employee acts on is the only one accepted until an administrator opens the flow. */
export async function listingPilot(c,env=process.env){
  if(env.AIONE_LISTING_FLOW_PILOT!=='true')return {limited:false};
  const v=(await c.query(`SELECT k.value,p.title,p.selection_workspace->'data'->>'item_code' AS code,s.state->'listing'->>'verified' AS verified
    FROM selection_workspace_config k LEFT JOIN product_opportunities p ON p.id=k.value->>'selectionId' LEFT JOIN listing_flow_state s ON s.selection_id=p.id WHERE k.key=$1`,[PILOT_KEY])).rows[0];
  return v?.value.open?{limited:false}:{limited:true,selectionId:v?.value.selectionId||null,title:v?.code||v?.title||null,verified:v?.verified==='true'};
}
/** Why this product accepts no listing command now, or null. */
export function listingBlock(pilot,record,itemCode){
  if(listingHeld(itemCode))return '此商品暂不上架，现有图片保留，仅供查看';
  if(pilot.limited&&pilot.selectionId&&pilot.selectionId!==record.id)return `试运行期间只开放一个商品（${pilot.title||'已选定'}），确认正常后再全面开放`;
  return null;
}
export async function claimListingPilot(c,record,itemCode,actorId){
  if((await listingPilot(c)).limited)await c.query('INSERT INTO selection_workspace_config(key,value) VALUES($1,$2) ON CONFLICT(key) DO NOTHING',[PILOT_KEY,JSON.stringify({selectionId:record.id,by:actorId,at:new Date().toISOString()})]);
  const reason=listingBlock(await listingPilot(c),record,itemCode);
  if(reason)fail(reason,403);
}
/** Administrator only: move the trial to another product, or open the flow once the trial product is verified on Rakuten. */
export async function changeListingPilot(c,{open,record,itemCode,actorId}){
  await c.query('SELECT 1 FROM selection_workspace_config WHERE key=$1 FOR UPDATE',[PILOT_KEY]);
  const pilot=await listingPilot(c);
  if(!pilot.limited)fail('商品上市已经全面开放',409);
  if(open&&!pilot.verified)fail('试运行商品尚未完成上架核实，暂不能全面开放',409);
  if(!open){
    if(listingHeld(itemCode))fail('此商品暂不上架，不能作为试运行商品',409);
    if((await c.query("SELECT 1 FROM listing_flow_commands WHERE selection_id=$1 AND status IN ('queued','processing') LIMIT 1",[pilot.selectionId])).rowCount)fail('当前试运行商品还有操作在执行，请完成后再更换',409);
  }
  const value={...(open?{open:true,selectionId:pilot.selectionId}:{selectionId:record.id}),by:actorId,at:new Date().toISOString()};
  await c.query('INSERT INTO selection_workspace_config(key,value) VALUES($1,$2) ON CONFLICT(key) DO UPDATE SET value=$2,version=selection_workspace_config.version+1,updated_at=now()',[PILOT_KEY,JSON.stringify(value)]);
}

/** One work item covers the whole listing. Only ERP's verified Rakuten read-back completes it. */
export async function syncListingWork(c,record,stage,listing={}){
  if(!record.owner_person_id)return;
  // Products already handled in ERP are not AIONE work until an employee acts on them here.
  if(!(await c.query("SELECT 1 FROM work_items WHERE id=$1 UNION ALL SELECT 1 FROM listing_flow_commands WHERE selection_id=$2 AND kind<>'folder_list' LIMIT 1",['product-listing:'+record.id,record.id])).rowCount)return;
  const status=stage.state==='ok'?'completed':record.archived_at?'cancelled':stage.state==='sys'?'waiting':stage.state==='bad'?'blocked':'in_progress';
  const data=record.selection_workspace.data||{};
  const title='商品上市－'+[record.selection_no,data.item_name||record.title].filter(Boolean).join('－');
  const metadata={url:'#/work?listing='+encodeURIComponent(record.id),selectionNo:record.selection_no,itemCode:data.item_code||null,stage:stage.step,nextAction:stage.label,
    businessDriven:true,visibility:'restricted',completionRule:'rakuten_listing_verified',acceptance:'楽天商品页及库存经ERP回读核实'};
  await c.query(`INSERT INTO work_items(id,title,work_type,status,owner_person_id,responsible_person_id,created_by_person_id,related_object_type,related_object_id,metadata,started_at,completed_at,result_summary)
    VALUES($1,$2,'product_listing',$3,$4,$4,$4,'product_opportunity',$5,$6,now(),CASE WHEN $3='completed' THEN now() END,$7)
    ON CONFLICT(id) DO UPDATE SET title=$2,status=$3,owner_person_id=$4,responsible_person_id=$4,metadata=work_items.metadata||$6::jsonb,result_summary=COALESCE($7,work_items.result_summary),
      completed_at=CASE WHEN $3='completed' THEN COALESCE(work_items.completed_at,now()) END,updated_at=now()
    WHERE (work_items.status,work_items.title,work_items.owner_person_id,work_items.metadata->>'stage',work_items.metadata->>'nextAction') IS DISTINCT FROM ($3,$2,$4,$6::jsonb->>'stage',$6::jsonb->>'nextAction')`,
  ['product-listing:'+record.id,title,status,record.owner_person_id,record.id,JSON.stringify(metadata),listing.url||null]);
  if(status==='completed')await recordListingWork(c,record,{action:'verified',key:listing.url||'verified',summary:'楽天上架成功并核实',uri:listing.url||null,
    detail:{store:listing.storeLabel||listing.store,url:listing.url,task:listing.task,syncedAt:listing.syncedAt}});
}
