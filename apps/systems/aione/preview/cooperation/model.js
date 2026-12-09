// Stage 1 isolated adapter only. No credentials, production API or financial computation.
export const STORE="aione:design-preview:cooperation-v1";
export const SOURCES="aione:design-preview:workspace-v11";
export const profiles={
 commerce:{id:"partner-commerce",name:"演示电商成员",kind:"外部个人",tags:["电商"],grants:["discover","source"]},
 live:{id:"partner-live",name:"演示直播成员",kind:"外部个人",tags:["直播"],grants:["discover","live"]},
 it:{id:"partner-it",name:"演示IT成员",kind:"外部个人",tags:["IT","AI"],grants:["discover","it"]},
 creative:{id:"partner-creative",name:"演示创意成员",kind:"外部个人",tags:["创意"],grants:["discover","image","video"]},
 factory:{id:"partner-factory",name:"演示厂家联系人",kind:"外部组织 · 示例工厂",tags:["供应链"],grants:["discover","supplier"]},
 multi:{id:"partner-multi",name:"演示多能力成员",kind:"外部个人",tags:["电商","IT","直播","创意"],grants:["discover","source","it"]},
};
export const capabilities=["电商","直播","创意","IT","AI","商品开发","供应链","专业服务"];
export const shortcuts=[
 ["discover","商品发现","电商","◎"],["source","找同款","电商","⌕"],["image","图片制作","创意","▧"],
 ["video","视频制作","创意","▷"],["listing","商品上架","电商","◇"],["operate","商品运营","电商","↗"],
 ["live","直播合作","直播","◉"],["it","技术合作","IT","⌘"],["ai","AI建议","AI","✧"],
 ["supplier","新品推荐","供应链","□"],["design","产品创意","商品开发","✎"],["service","专业建议","专业服务","◌"]];
const seeds=[
 ["find","寻找优质采购来源","source","电商","claim"],
 ["image","制作商品主图","image","创意","claim"],
 ["video","商品短视频制作","video","创意","claim"],
 ["live","冬季商品直播合作","live","直播","apply"],
 ["it","AIONE隔离Preview可访问性检查","it","IT","apply"],
 ["supplier","厂家新品与报价推荐","supplier","供应链","apply"],
 ["listing","乐天上架资料准备","listing","电商","apply"],
 ["operate","商品经营优化建议","operate","电商","apply"]];
export function initial(){return {version:1,opportunities:seeds.map(([id,title,grant,tag,mode])=>({id:"DEMO-OP-"+id,title,grant,tag,mode,state:"open",owner:null,ruleVersion:"DEMO-v1",deadline:"约定后确认",reward:"报酬方式待双方正式约定；本演示不产生收益",goal:grant==="it"?"检查隔离Preview键盘访问与手机溢出，不接触生产数据":"提交可核验的业务成果与来源证据",criteria:grant==="it"?"提供复现步骤、影响范围、截图与最小建议；不得索取生产凭据":"资料完整、来源可核验、范围符合约定，由内部负责人验收",submissions:[],events:[]})),notes:[],customTags:{}};}
export function load(storage){
 let state;try{state=JSON.parse(storage.getItem(STORE))||initial()}catch{state=initial()}
 for(const r of sourceStore(storage).records.filter(r=>r.externalSubmission&&!r.selectionId&&!r.candidates?.length)){
  const id="SOURCE-WORK-"+r.id;if(!state.opportunities.some(o=>o.id===id))state.opportunities.push({id,sourceId:r.id,title:"找同款："+(r.title||r.rawShare||"图片来源"),grant:"source",tag:"电商",mode:"claim",state:r.owner?"active":"open",owner:r.owner,ruleVersion:"DEMO-v1",deadline:"待约定",reward:"正式报酬待约定",goal:"为已提交来源寻找可核验采购来源",criteria:"提交采购链接及同款判断，内部确认采用",submissions:[],events:[]});
 }
 return state;
}
export function save(storage,state){storage.setItem(STORE,JSON.stringify(state))}
export function permitted(actor,op){return !!actor?.grants?.includes(op.grant)}
export function act(state,id,action,actor,payload={}){
 const op=state.opportunities.find(x=>x.id===id);if(!op)throw Error("合作机会不存在");
 const manager=actor.id==="manager";
 const push=()=>op.events.push({id:op.id+":"+action+":"+op.events.length,actor:actor.id,action,at:new Date().toISOString(),submissionVersion:op.submissions.length});
 if(action==="participate"){
  if(!permitted(actor,op))throw Error("当前身份没有此专项授权；能力标签不授予权限");
  if(op.state!=="open"||op.owner)throw Error("机会已被参与，请刷新");
  if(payload.agreed!==true)throw Error("请确认演示合作条件");
  op.owner=actor.id;op.state=op.mode==="apply"?"applied":"active";op.agreedVersion=op.ruleVersion;
 }else if(action==="approve"){
  if(!manager||op.state!=="applied")throw Error("只有内部验收人可批准申请");op.state="active";
 }else if(action==="submit"){
  if(!permitted(actor,op)||op.owner!==actor.id||!["active","returned"].includes(op.state))throw Error("当前不可提交");
  if(!payload.text?.trim())throw Error("请填写成果说明和核验依据");
  op.submissions.push({version:op.submissions.length+1,actor:actor.id,text:payload.text.trim(),at:new Date().toISOString()});op.state="submitted";
 }else if(["accept","return","reject"].includes(action)){
  if(!manager||op.state!=="submitted")throw Error("只有内部验收人可处理当前提交");
  if(!payload.reason?.trim())throw Error("请填写验收依据或退回原因");
  op.state={accept:"accepted",return:"returned",reject:"rejected"}[action];op.review={actor:actor.id,reason:payload.reason,version:op.submissions.length};
 }else if(action==="release"){
  if(op.owner!==actor.id||!["applied","active","returned"].includes(op.state))throw Error("当前不可释放");
  op.owner=null;op.state="open";
 }else throw Error("未知操作，默认拒绝");
 push();return op;
}
export const status={open:"可参与",applied:"申请待审",active:"进行中",submitted:"待验收",returned:"已退回",accepted:"已采用",rejected:"未采用"};
export function sourceStore(storage){try{return JSON.parse(storage.getItem(SOURCES))||{records:[]}}catch{return {records:[]}}}
export function addSources(storage,rows,actor,mode="pending"){
 const saved=sourceStore(storage);let added=0,duplicates=0;
 for(const row of rows){
  if(row.error)throw Error(row.error);
  const signature=row.identity||row.normalizedUrl||row.rawUrl||JSON.stringify([row.rawShare,row.images]);
  if(saved.records.some(x=>x.ecosystemSignature===signature||row.rawUrl&&x.rawUrl===row.rawUrl)){duplicates++;continue}
  const id="DISC-"+crypto.randomUUID(),at=new Date().toISOString();
  saved.records.push({...row,id,ecosystemSignature:signature,createdAt:at,discoverer:actor.id,importer:actor.id,owner:mode==="self"?actor.id:null,sourceConfirmed:false,candidates:row.purchaseUrl?[{id:"CAND-"+id,url:row.purchaseUrl,match:"待判断",note:"成员提供已有来源，待内部确认"}]:[],events:[{action:"来源提交（隔离演示）",actor:actor.id,at}],data:{sourceUrl:"",custom_商品长标题中文:row.title||""},notes:{},selectionId:null,externalSubmission:true});added++;
 }
 storage.setItem(SOURCES,JSON.stringify(saved));return {added,duplicates};
}

// Preview projection updates the existing source object, never a second product.
export function projectSource(storage,op,action,actor,payload={}){
 if(!op.sourceId)return;
 const saved=sourceStore(storage),r=saved.records.find(r=>r.id===op.sourceId);if(!r)throw Error("来源不存在");
 if(action==="participate")r.owner=actor.id;
 if(action==="release")r.owner=null;
 if(action==="submit"){
  const url=new URL(payload.purchaseUrl);if(!["http:","https:"].includes(url.protocol)||url.username||url.password)throw Error("采购链接无效");
  if(!r.candidates.some(c=>c.url===url.href))r.candidates.push({id:"CAND-"+crypto.randomUUID(),url:url.href,match:"待判断",note:payload.text,actor:actor.id});
 }
 r.events.push({action:"合作机会："+action,actor:actor.id,at:new Date().toISOString()});
 storage.setItem(SOURCES,JSON.stringify(saved));
}
