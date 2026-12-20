import {isDeepStrictEqual} from 'node:util';

// A projection of the saved sample request into the existing work_items service.
// No second product, procurement table or ERP command is created here.
export function samplePurchaseDemand(record,{eligibleBuyer=false}={}) {
 const ws=record.selection_workspace||{},s=ws.assessments?.sample||{},d=ws.data||{};
 const missing=[];
 if(!s.buyer)missing.push('采购负责人');else if(!eligibleBuyer)missing.push('采购负责人现有商品访问权限');
 const url=s.purchaseUrl||d.sourceUrl||'';
 if(!/^https?:\/\//i.test(url))missing.push('采购链接');
 if(!Number.isInteger(Number(s.quantity))||Number(s.quantity)<1)missing.push('采购数量');
 if(s.unitPrice==null||s.unitPrice===''||!Number.isFinite(Number(s.unitPrice))||Number(s.unitPrice)<0)missing.push('参考单价');
 const purchased=!!s.purchaseDate||s.lifecycle?.events?.some(e=>e.type==='purchase-confirmed'&&e.date);
 return {required:s.required===true,selectionId:record.id,selectionNo:record.selection_no,
  skuId:s.skuId||null,quantity:s.quantity??null,unitPrice:s.unitPrice??null,purchaseUrl:url,
  buyer:s.buyer||null,entryOwner:record.owner_person_id||null,missing,
  state:purchased?'purchased':s.required!==true?'cancelled':missing.length?'incomplete':'ready',
  purchaseDate:s.purchaseDate||null,arrivalDate:s.arrivalDate||null};
}

export function protectPurchasedSample(previous,next){
 if(!previous?.purchaseDate&&!previous?.lifecycle?.events?.some(e=>e.type==='purchase-confirmed'&&e.date))return;
 for(const key of ['skuId','quantity','unitPrice','buyer','purchaseUrl'])
  if(!isDeepStrictEqual(previous[key]??null,next[key]??null))throw Object.assign(new Error('已有采购事实，不能覆盖SKU、数量、成交价、采购人或采购链接；请保留原采购记录'),{statusCode:409});
}

export async function syncSamplePurchaseTask(c,record,actor,{eligibleBuyer=false}={}){
 const demand=samplePurchaseDemand(record,{eligibleBuyer}),id='selection-sample-purchase:'+record.id;
 const old=(await c.query('SELECT * FROM work_items WHERE id=$1 FOR UPDATE',[id])).rows[0];
 if(!old&&['incomplete','cancelled'].includes(demand.state))return demand;
 // Never revoke a recorded purchase because the employee subsequently skips testing.
 const executionStarted=old?.status==='in_progress'||old?.metadata?.executionStarted===true;
 const status=demand.state==='purchased'?'completed':demand.state==='cancelled'?(executionStarted?'blocked':'cancelled'):demand.state==='incomplete'?'blocked':old?.status==='in_progress'&&old.owner_person_id===demand.buyer?'in_progress':'pending';
 const metadata={businessDriven:true,visibility:'restricted',workType:'procurement',executionStarted,completionRule:'sample_purchase_confirmed',
  url:'#/product-home?view=entry&id='+encodeURIComponent(record.id)+'&tab=sample',
  selectionNo:record.selection_no,demand,acceptance:'原样品资料记录有效采购事实后自动完成；到样及测试分别保留业务记录'};
 if(old&&old.status===status&&old.owner_person_id===demand.buyer&&isDeepStrictEqual(old.metadata?.demand,demand))return demand;
 if(old?.owner_person_id&&old.owner_person_id!==demand.buyer)await c.query("UPDATE work_item_participants SET left_at=COALESCE(left_at,now()) WHERE work_item_id=$1 AND person_id=$2 AND participant_role='assignee'",[id,old.owner_person_id]);
 await c.query(`INSERT INTO work_items(id,title,work_type,status,owner_person_id,responsible_person_id,assigned_by_person_id,created_by_person_id,related_object_type,related_object_id,metadata,completed_at)
 VALUES($1,$2,'procurement',$3,$4,$4,$5,$5,'product_opportunity',$6,$7,CASE WHEN $3='completed' THEN now() END)
 ON CONFLICT(id) DO UPDATE SET status=$3,owner_person_id=$4,responsible_person_id=$4,assigned_by_person_id=CASE WHEN work_items.owner_person_id IS DISTINCT FROM $4 THEN $5 ELSE work_items.assigned_by_person_id END,metadata=work_items.metadata||$7::jsonb,updated_at=now(),completed_at=CASE WHEN $3='completed' THEN COALESCE(work_items.completed_at,now()) END`,
 [id,'样品采购－'+record.selection_no+'－'+(record.selection_workspace.data.item_name||record.title||''),status,demand.buyer,actor,record.id,JSON.stringify(metadata)]);
 if(demand.buyer)await c.query(`INSERT INTO work_item_participants(id,work_item_id,person_id,participant_role,metadata) VALUES($1,$2,$3,'assignee','{"source":"sample-purchase"}') ON CONFLICT(work_item_id,person_id,participant_role) DO UPDATE SET left_at=NULL`,[id+':'+demand.buyer,id,demand.buyer]);
 await c.query('INSERT INTO selection_workspace_events(selection_id,actor_id,action,version,detail) VALUES($1,$2,$3,$4,$5)',[record.id,actor,'sample-purchase-task',record.record_version,JSON.stringify({owner:demand.buyer,previousOwner:old?.owner_person_id||null,taskId:id,status})]);
 return demand;
}
