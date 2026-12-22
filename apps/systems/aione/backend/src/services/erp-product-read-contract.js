import {productSaleUrl,profitRange,costResultRate} from '../../../js/services/erp-product-facts.js';
import {reconcileCosts} from './selection-cost-reconciliation.js';
import { createHash } from "node:crypto";
export const AUTH_MAX_AGE_MS = 180000; // Same freshness horizon as employee-master.profile.
export const CHUNK_BYTES = 256 * 1024;
export const MAX_IMAGE_BYTES = 20 * 1024 * 1024;
export const hash = (bytes) => createHash("sha256").update(bytes).digest("hex");
/** @returns {never} */
export function reject(message, statusCode = 400) {
  throw Object.assign(new Error(message), { statusCode });
}
const text = (v, max = 240) =>
  typeof v === "string" && v.length <= max && !/[\u0000-\u001f]/.test(v);
export function validateSnapshot(s, now = Date.now()) {
  if (
    s?.schemaVersion !== 1 ||
    !Number.isFinite(Date.parse(s.capturedAt)) ||
    Date.parse(s.capturedAt) > now + 30000 ||
    now - Date.parse(s.capturedAt) > AUTH_MAX_AGE_MS ||
    !Array.isArray(s.products) ||
    s.products.length > 5000
  )
    reject("正式商品快照无效");
  const codes = new Set(),
    ids = new Set();
  const products = s.products.map((p) => {
    if (
      !text(p.itemCode, 100) ||
      !p.itemCode ||
      codes.has(p.itemCode) ||
      !text(p.name) ||
      !Array.isArray(p.allowedMembers) ||
      p.allowedMembers.length > 2000 ||
      p.allowedMembers.some((m) => !/^\d{3,12}$/.test(m)) ||
      !Array.isArray(p.assets) ||
      p.assets.length > 300
    )
      reject("正式商品无效");
    codes.add(p.itemCode);
    const assets = p.assets.map((a, index) => {
      if (
        !text(a.id, 100) ||
        !a.id ||
        ids.has(a.id) ||
        !text(a.taskId, 100) ||
        !text(a.filename) ||
        !text(a.imageType, 80) ||
        !text(a.subtype || "", 160) ||
        !text(a.reviewStatus, 80) ||
        !/^[a-f0-9]{64}$/.test(a.sha256) ||
        a.order !== index ||
        typeof a.approved !== "boolean" ||
        typeof a.current !== "boolean" ||
        !Number.isInteger(a.revision)
      )
        reject("正式商品图片无效");
      ids.add(a.id);
      return {
        id: a.id,
        taskId: a.taskId,
        filename: a.filename,
        imageType: a.imageType,
        subtype: a.subtype || "",
        reviewStatus: a.reviewStatus,
        sha256: a.sha256,
        order: index,
        approved: a.approved,
        current: a.current,
        revision: a.revision,
      };
    });
    if (p.status !== null && !text(p.status, 80)) reject("制作状态无效");
    if (
      !Array.isArray(p.taskStatuses) ||
      p.taskStatuses.some((v) => !text(v, 80))
    )
      reject("任务状态无效");
    if (p.ownerMemberId != null && !/^\d{3,12}$/.test(p.ownerMemberId))
      reject("商品关联无效");
    if (
      p.selectionId != null &&
      !/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(
        p.selectionId,
      )
    )
      reject("选品身份无效");
    return {
      itemCode: p.itemCode,
      selectionId: p.selectionId || null,
      ownerMemberId: p.ownerMemberId || null,
      name: p.name,
      ...productFacts(p),
      status: p.status,
      taskStatuses: p.taskStatuses,
      allowedMembers: [...new Set(p.allowedMembers)],
      assets,
    };
  });
  return {
    schemaVersion: 1,
    capturedAt: new Date(s.capturedAt).toISOString(),
    products,
  };
}
export function readState(state, now = Date.now()) {
  const age = now - Date.parse(state?.snapshot?.capturedAt);
  const heartbeatAge = now - new Date(state?.heartbeat_at).getTime();
  return {
    lastSyncedAt: state?.received_at || null,
    sourceCapturedAt: state?.snapshot?.capturedAt || null,
    connection:
      !state?.heartbeat_at || heartbeatAge > AUTH_MAX_AGE_MS
        ? "unknown"
        : state.connection_state,
    stale: !Number.isFinite(age) || age < -30000 || age > AUTH_MAX_AGE_MS,
  };
}
export function authorize(
  state,
  member,
  itemCode,
  { now = Date.now() } = {},
) {
  if (!member) reject("请登录有效员工账号", 401);
  const p = state?.snapshot?.products?.find(
    (p) => p.itemCode === itemCode && p.allowedMembers.includes(member),
  );
  if (!p) reject("记录不存在或无权访问", 404);
  authorizeFresh(state, now);
  return p;
}
export function cacheKey(code, asset, variant, member) {
  return hash(JSON.stringify([code, asset.id, asset.sha256, variant, member, "v1"]));
}
export function publicProduct(p, member) {
  const { allowedMembers: _allowedMembers, ...rest } = p;
  const expose=r=>!r ? {state:'unknown',reason:'无可信责任记录'} : r.visibleTo && !r.visibleTo.includes(member) ? {state:'restricted'} : Object.fromEntries(Object.entries(r).filter(([k])=>k!=='visibleTo'));
  rest.responsibilities=Object.fromEntries(Object.entries(p.responsibilities||{}).map(([k,v])=>[k,expose(v)]));
  rest.channels=p.channels.map(c=>({...c,listingResponsibility:expose(c.listingResponsibility),operationsResponsibility:expose(c.operationsOverride && c.operationsOverride.state!=='unknown' ? c.operationsOverride : c.operationsResponsibility)}));
  for(const c of rest.channels)delete c.operationsOverride;
  return rest;
}


// All consumers receive this one bounded, allowlisted projection. No raw ERP documents.
const optionalText = (value, max = 240) => {
  if (value == null || value === "") return null;
  if (!text(value, max)) reject("商品字段无效");
  return value;
};
const amount = (value) => {
  if (value == null) return null;
  if (typeof value !== "number" || !Number.isFinite(value) || value < 0) reject("金额无效");
  return value;
};
const date = (value) => {
  if (value == null) return null;
  if (typeof value !== "string" || !/T.*(?:Z|[+-]\d{2}:\d{2})$/.test(value) || !Number.isFinite(Date.parse(value))) reject("时间缺少明确时区");
  return new Date(value).toISOString();
};
const list = (value, max) => {
  if (!Array.isArray(value) || value.length > max) reject("商品关系无效");
  return value;
};
const safeUrl = value => {
  if (!value) return null;
  try { const u = new URL(value); if(u.protocol !== "https:" || u.username || u.password) throw Error(); return u.href; }
  catch { reject("商品链接无效"); }
};
function stock(value) {
  if (value == null) return null;
  if(typeof value.quantity !== "number" || !Number.isFinite(value.quantity) || !text(value.unit,80) || !value.unit || value.source !== "ERP Bin.actual_qty") reject("库存口径无效");
  return {quantity:value.quantity,unit:value.unit,source:value.source};
}
// Read facts only. Missing evidence never falls back to ERP owner/creator/operator.
export function responsibility(value, sources) {
 if(value==null)return {state:'unknown',reason:'无可信责任记录'};
 if(!['verified','unassigned','unknown','conflict','restricted'].includes(value.state))reject('责任状态无效');
 const visibleTo=value.visibleTo==null?null:list(value.visibleTo,2000);
 if(visibleTo?.some(v=>!/^\d{3,12}$/.test(v)))reject('责任可见范围无效');
 if(value.state!=='verified')return {state:value.state,reason:optionalText(value.reason),...(visibleTo?{visibleTo}:{})};
 if(!/^\d{3,12}$/.test(value.memberId)||!sources.includes(value.source)||!text(value.reference,160)||!value.reference)reject('责任事实缺少明确来源');
 return {state:'verified',memberId:value.memberId,name:optionalText(value.name),source:value.source,reference:value.reference,at:date(value.at),...(visibleTo?{visibleTo}:{})};
}
export function selectionContribution(p, linked) {
 const result={...p,selectionId:null,selectionNumber:null,selectionContributor:{state:p.selectionId?'restricted':'unknown',reason:p.selectionId?'原选品关联不可核实或无访问权':'无已核实选品关联'}};
 if(!linked||linked.itemCode!==p.itemCode)return result;
 result.selectionId=p.selectionId;result.selectionNumber=linked.selectionNumber;
 result.selectionContributor=responsibility(linked.contributor,['selection-workspace.confirmedBy']);
 return result;
}
function productFacts(p) {
  const skuIds = new Set();
  const skus = list(p.skus || [], 1000).map(s => {
    if(!text(s.itemCode,100) || !s.itemCode || skuIds.has(s.itemCode) || s.parentItemCode !== p.itemCode) reject("SKU身份冲突");
    skuIds.add(s.itemCode);
    return {itemCode:s.itemCode,parentItemCode:p.itemCode,name:optionalText(s.name),
      attributes:list(s.attributes || [],50).map(a=>({name:optionalText(a.name,100),value:optionalText(a.value)})),
      purchasePriceCny:amount(s.purchasePriceCny),stock:stock(s.stock)};
  });
  const recordIds = new Set(), shops = new Set();
  const channels = list(p.channels || [],100).map(c => {
    if(!text(c.id,100) || !c.id || recordIds.has(c.id) || !text(c.storeId,100) || !c.storeId || !text(c.platform,80) || !c.platform) reject("店铺关系冲突");
    recordIds.add(c.id);
    const key = JSON.stringify([c.platform,c.storeId]);
    if(shops.has(key)) reject("同一商品店铺映射冲突，需核实");
    shops.add(key);
    if(!["verified","pending","failed","unknown"].includes(c.publication)) reject("发布状态无效");
    if(!["active","inactive","unknown"].includes(c.saleState)) reject("销售状态无效");
    const prices=list(c.prices || [],1000).map(r=>({sku:optionalText(r.sku,100),amount:amount(r.amount),currency:optionalText(r.currency,3)}));
    const verifiedAt = date(c.verifiedAt),saleVerifiedAt=date(c.saleVerifiedAt);
    if(c.publication === "verified" && !verifiedAt) reject("缺少发布核实时间");
    if(c.saleState !== "unknown" && (!saleVerifiedAt || c.saleSource !== "verified-platform-readback")) reject("缺少当前销售证据");
    return {id:c.id,platform:c.platform,storeId:c.storeId,storeName:optionalText(c.storeName),publication:c.publication,
      saleState:c.saleState,verifiedAt,saleVerifiedAt,saleSource:c.saleSource === "verified-platform-readback" ? c.saleSource:null,
      skuMappings:list(c.skuMappings || [],1000).map(m=>{if(!text(m.id,100)||!m.id||(!skuIds.has(m.itemCode)&&m.itemCode!==p.itemCode)||typeof m.verified!=='boolean')reject('平台SKU关联无效');const at=date(m.verifiedAt);if(m.verified&&!at)reject('平台SKU缺少核实时间');return {id:m.id,itemCode:m.itemCode,externalSku:optionalText(m.externalSku),sellerSku:optionalText(m.sellerSku),verified:m.verified,verifiedAt:at};}),
      externalId:optionalText(c.externalId),url:c.publication === "verified" ? productSaleUrl(safeUrl(c.url),c.platform):null,prices,
      listingResponsibility:responsibility(c.listingResponsibility,['listing-task']),
      operationsResponsibility:responsibility(c.operationsResponsibility,['store-master']),
      operationsOverride:c.operationsOverride?responsibility(c.operationsOverride,['product-store-assignment']):null,
      estimatedProfit:channelProfit(c,prices,skus)};
  });
  return {itemId:optionalText(p.itemId,140),category:optionalText(p.category),brand:optionalText(p.brand),unit:optionalText(p.unit,80),
    material:optionalText(p.material,500),createdAt:date(p.createdAt),selectionNumber:optionalText(p.selectionNumber,100),
    responsibilities:{images:responsibility(p.responsibilities?.images,['design-task']),video:responsibility(p.responsibilities?.video,['video-task'])},
    skus,skuCount:skus.length,purchasePriceCny:amount(p.purchasePriceCny),stock:stock(p.stock),channels,
    // These facts are deliberately not inferred from files, arbitrary tasks or a successful sync.
    progress:{images:"unknown",listing:channels.length && channels.every(c=>c.publication === "verified") ? "verified" : "unknown",operations:"unknown"},
    estimatedProfit:profitRange(channels.map(c=>c.estimatedProfit)),
    salePriceJpy:salePriceRange(channels)};
}
export function salePriceRange(channels) {
  const active=channels.filter(c=>c.saleState === "active" && c.saleSource === "verified-platform-readback" && c.saleVerifiedAt);
  if(!active.length || active.some(c=>!c.prices.length) || channels.some(c=>c.saleState === "unknown")) return null;
  const prices=active.flatMap(c=>c.prices);
  if(!prices.length || prices.some(p=>p.currency !== "JPY" || p.amount == null)) return null;
  return {min:Math.min(...prices.map(p=>p.amount)),max:Math.max(...prices.map(p=>p.amount)),currency:"JPY"};
}
export function authorizeFresh(state, now = Date.now()) {
  const status=readState(state,now);
  if(status.stale || status.connection !== "online") reject("权限或ERP连接暂不可核验，请稍后重试",503);
}
export function queryProducts(products, member, query = {}) {
  const q=String(query.q || "").trim().toLowerCase().slice(0,100),page=Number(query.page || 0),pageSize=Number(query.pageSize || 24);
  if(!Number.isInteger(page)||page<0||!Number.isInteger(pageSize)||pageSize<1||pageSize>100) reject("分页无效");
  const sort=query.sort || "code",order=query.order || "asc";
  if(!["code","name","created"].includes(sort)||!["asc","desc"].includes(order)) reject("排序无效");
  const category=String(query.category || ""),brand=String(query.brand || "");
  const visible=products.filter(p=>p.allowedMembers.includes(member));
  const selected=visible.filter(p=>(!category||p.category===category)&&(!brand||p.brand===brand)&&(!q||[p.itemCode,p.name,...(p.selectionContributor?.state==='verified'?[p.selectionContributor.memberId,p.selectionContributor.name||'']:[]),...p.skus.map(s=>s.itemCode)].some(v=>v.toLowerCase().includes(q))));
  const field={code:"itemCode",name:"name",created:"createdAt"}[sort],direction=order === "desc" ? -1:1;
  selected.sort((a,b)=>direction*(String(a[field]||"").localeCompare(String(b[field]||""),"en") || a.itemCode.localeCompare(b.itemCode,"en")));
  return {total:selected.length,page,pageSize,items:selected.slice(page*pageSize,(page+1)*pageSize),
    facets:{categories:[...new Set(visible.map(p=>p.category).filter(Boolean))].sort(),brands:[...new Set(visible.map(p=>p.brand).filter(Boolean))].sort()}};
}

// Only matching, traceable existing calculation results, never selection-wide estimates.
function channelProfit(channel,prices,skus) {
 const calculated=prices.map(price=>{
  if(channel.saleState!=='active'||channel.saleSource!=='verified-platform-readback'||price.currency!=='JPY'||!(price.amount>0)||!skus.some(s=>s.itemCode===price.sku))return null;
  const e=list(channel.profitEvidence||[],1000).find(e=>e.itemCode===price.sku&&e.salePriceJpy===price.amount);
  if(!e||e.source!=='erp-cost-runner'||e.storeId!==channel.storeId||e.saleVerifiedAt!==channel.saleVerifiedAt||e.salePriceJpy!==price.amount||!e.ruleVersion||!e.parameterVersion||!Number.isFinite(Date.parse(e.calculatedAt))||Date.parse(e.calculatedAt)<Date.parse(channel.saleVerifiedAt)||Date.parse(e.calculatedAt)>Date.now()+30000)return null;
  const result=e.result;
  if(result?.ruleVersion!==e.ruleVersion||result?.parameterVersion!==e.parameterVersion||result?.results?.custom_实际售价!==price.amount||result?.results?.custom_单个采购价!==skus.find(s=>s.itemCode===price.sku)?.purchasePriceCny)return null;
  const rate=costResultRate({...result,reconciliation:reconcileCosts(result)});
  return rate==null?null:{min:rate,max:rate};
 });
 return profitRange(calculated,prices.length||1);
}
