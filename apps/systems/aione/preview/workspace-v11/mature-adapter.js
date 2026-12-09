// Preview-only in-memory adapter. Never forwards requests to production.
import { assessmentValue } from "../../js/services/selection-assessment.js";
const clone = v => structuredClone(v);
const records = new Map();
const media = new Map();
export function createMatureAdapter(subject, {readOnly=false,identity,ownerName,selectorName}={}) {
 const id=subject.id, initial=subject.data||{};
 const storageKey="aione:isolated-mature:"+id;
 if(!records.has(id)){try{const saved=JSON.parse(sessionStorage.getItem(storageKey)||"null");if(saved){records.set(id,saved.record);media.set(id,new Map(saved.media||[]));}}catch{}}
 if(!records.has(id)) records.set(id,{id,selectionNo:subject.selectionId||"DEMO-SELECTION",version:1,status:"draft",archived:!!subject.archived,ownerName:"隔离演示员工",selectorName:"隔离演示员工",assets:[],auxiliaryAssets:[],marketAssets:[],sampleAssets:[],events:[],jobs:[],data:{sourceUrl:subject.purchaseUrl||"https://example.com/demo-product",custom_商品长标题中文:subject.title||"【隔离演示】收纳盒",item_name:"【隔离演示】收纳盒",custom_单个采购价:20,custom_单个净重g:200,custom_套装数量:1,stock_uom:"Nos",custom_国际物流方式:"演示空运",custom_中国包装方式:"演示纸箱",custom_日本包装物:"演示包装",custom_日本发货尺寸:"演示60尺寸",custom_中国国内运费:5,custom_实际售价:1800,salesPlatform:"Rakuten",referenceLinks:[],skus:[],...initial}});
 let boot;
 const command=async(action,body)=>{const response=await fetch("/__design/mature-command",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({action,body,record:output(),pricing:pricing(get().data)})});const result=await response.json();if(!response.ok)throw Error(result.error||"演示请求失败");return result;};
 const assetData=media.get(id)||new Map(); media.set(id,assetData);
 const get=()=>records.get(id);
 get().selector=subject.discoverer || get().selector || "preview-employee";get().owner=subject.owner || get().owner || "preview-employee";
 if(ownerName)get().ownerName=ownerName;if(selectorName)get().selectorName=selectorName;
 if(!get().assets.length && !get().demoImageSeeded){for(const [i,img] of (subject.images||[]).entries()){const asset={id:"demo-image-"+i,filename:img.name||"demo.png",content_type:"image/png"};get().assets.push(asset);assetData.set(asset.id,img.data);}get().demoImageSeeded=true;}
 const output=()=>{get().assessments ||= assessmentValue(get());const r=clone(get());r.pricing=pricing(r.data);try{sessionStorage.setItem(storageKey,JSON.stringify({record:get(),media:[...assetData]}));}catch{}return r;};
 const recordEvent=action=>get().events.push({created_at:new Date().toISOString(),actor_id:identity?.name||"隔离演示员工",action:"模拟："+action});
 async function api(path,method="GET",body={}) {
  if(readOnly && method!=="GET" && path!=="/calculate")throw Error("当前演示对象只读，无权修改");
  if(path.startsWith("/records/") && body.version!=null && body.version!==get().version)throw Object.assign(Error("演示版本冲突"),{status:409});
  if(path==="/bootstrap"){boot ||= await fetch("/__design/mature-bootstrap").then(r=>{if(!r.ok)throw Error("隔离参数读取失败");return r.json();});return {...boot,identity:identity?{...boot.identity,...identity}:boot.identity};}
  if(path==="/calculate") return pricing(body);
  if(path==="/confirmation-check") return command("confirmation",body);
  if(path==="/sku-file")return command("sku-file",body);
  if(path.endsWith("/sample-logistics"))return command("sample-logistics",body);
  if(path.endsWith("-report")){const result=await command(path.endsWith("/market-report")?"market-report":"sample-report",body);if(body.format==="pdf"){const assetId=crypto.randomUUID();assetData.set(assetId,"data:application/pdf;base64,"+result.base64);return {assetId,filename:result.filename,downloadName:result.filename,archive:"preview_only"};}return result;}
  if(path==="/batch") {
   if(body.action==="confirm"){get().status="confirmed";get().data.item_code ||= "DEMO-ONLY-001";get().version++;recordEvent("确认选品（未联系ERP）");}
   else if(body.action==="submit"){get().jobs=[{id:"mock-job",status:"failed",result:{message:"演示提交：外部ERP未连接；没有创建真实任务"}}];recordEvent("演示提交及失败恢复");}
   else throw Error("Mock未实现此批量动作");
   return {items:[output()]};
  }
  if(path.startsWith("/jobs/")) {get().jobs=[];recordEvent("清除模拟失败，允许再次体验");return {ok:true};}
  if(path==="/records" || path==="/records/"+encodeURIComponent(id)) {
   if(method!=="GET"){if(body.version!=null&&body.version!==get().version)throw Object.assign(Error("演示版本冲突"),{status:409});get().data=clone(body.data);get().version++;recordEvent("保存草稿");}
   return output();
  }
  if(path.endsWith("/assessments")){get().assessments=await command("assessment",body);get().data.selectionRationale=get().assessments.rationale;get().version++;recordEvent("保存调研及样品");return output();}
  if(path.endsWith("/assets")){
   const kind=body.kind||"product",key=kind==="product"?"assets":kind+"Assets";
   get()[key] ||= [];
   if(method==="POST"){
    if(body.sourceUrl) throw Error("隔离Preview不抓取外部图片；请上传演示图片");
    const asset={id:crypto.randomUUID(),filename:body.filename||"demo.png",content_type:/\.pdf$/i.test(body.filename)?"application/pdf":"image/png"};
    assetData.set(asset.id,"data:"+asset.content_type+";base64,"+body.base64);get()[key].push(asset);return clone(asset);
   }
   get()[key]=(body.ids||[]).map(a=>get()[key].find(x=>x.id===a)).filter(Boolean);return {ok:true};
  }
  throw Error("隔离Mock尚未覆盖此操作："+method+" "+path+"；没有调用正式服务");
 }
 return {api,imageUrl:async(_,asset)=>assetData.get(asset)||"",fetch:async()=>{throw Error("隔离Mock不访问正式下载接口");},getRecord:output,setDraft:data=>{get().data=clone(data);output();},getImages:()=>get().assets.map(a=>({name:a.filename,data:assetData.get(a.id)})).filter(a=>a.data)};
}
// Deliberately synthetic interaction calculation; not the ERP pricing engine.
function pricing(d){
 const purchase=Number(d.custom_单个采购价||0)*20,freight=Number(d.custom_单个净重g||0)*0.5,cn=Number(d.custom_中国国内运费||0)*20;
 const price=Number(d.custom_实际售价||0),warehouse=purchase+freight+cn+50,delivery=350,platform=price*.1,operations=price*["custom_aione_coupon","custom_aione_points","custom_aione_ads","custom_aione_other"].reduce((a,k)=>a+Number(d[k]||0)/100,0),profit=price-warehouse-delivery-platform-operations;
 const values={"到日本仓成本":warehouse,"日本配送日本":delivery,"平台交易成本":platform,"销售运营成本":operations,"国际物流成本":freight,"中国包装成本":30,"日本包装成本":50,"日本配送费":300,"未运营毛利润":profit+operations,"未运营毛利率":price?(profit+operations)/price*100:0,"运营后毛利润":profit,"运营后毛利率":price?profit/price*100:0,"目标毛利率达标售价":(warehouse+delivery)/.6,"未运营保本售价":(warehouse+delivery)/.9,"运营后保本售价":(warehouse+delivery)/.9};
 return {status:"estimated",message:"合成参数模拟计算；不是ERP计算结果",results:Object.fromEntries(Object.entries(values).map(([k,v])=>["custom_"+k,v])),breakdown:{purchase_jpy:purchase,cn_domestic:cn,duty:20},operationFees:[0,0,0,0],calculationContext:{platformRate:10,targetMargin:30,exchange:20,tariffRate:5}};
}

export { pricing as mockPricing };
