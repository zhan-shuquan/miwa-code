import {mountObjectInteractions} from '../components/object-interactions.js';
import {productSaleUrl} from '../services/erp-product-facts.js';
import {createWorkspaceBatchSelection} from '../components/workspace-batch-selection.js';
import {aioneApi} from '../services/aione-api-client.js';
import {createUniversalWorkspace} from '../components/universal-workspace.js';
import {renderObjectCards,renderObjectList,businessModulesHtml,objectChannelSummaryHtml} from '../components/object-presenter.js';
import {renderPageHeader} from '../components/page-header.js';
import {openObjectReadPopover} from '../components/object-action-controls.js';
import {createArtworkImages} from '../components/artwork-images.js';
import {openColumnEditor} from './selection-column-editor.js';
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const route=p=>'#/product-home?view=products&id='+encodeURIComponent(p.itemCode);
const date=v=>v?new Date(v).toLocaleString('zh-CN',{timeZone:'Asia/Tokyo',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit'}):'未记录';
const price=v=>v==null?'—':Number(v).toLocaleString('zh-CN',{maximumFractionDigits:2});
const range=p=>p.salePriceJpy?price(p.salePriceJpy.min)+(p.salePriceJpy.min!==p.salePriceJpy.max?'–'+price(p.salePriceJpy.max):''):'—';
const stock=p=>p.stock?price(p.stock.quantity)+' '+p.stock.unit:'—';
const platformName=v=>({Rakuten:'乐天',Amazon:'日本亚马逊','TikTok Shop':'TikTok'})[v]||v;
const publication=v=>({verified:'已核实发布',pending:'发布处理中',failed:'发布异常',unknown:'发布待核实'})[v]||'待核实';
export function channelSummary(p) {
  const platforms=[...new Set(p.channels.map(c=>c.platform))];
  return platforms.map(platform=>{const rows=p.channels.filter(c=>c.platform===platform),verified=rows.filter(c=>c.publication==='verified').length;
    return {platform,rows,label:verified?`${verified}店已核实发布`:`${rows.length}店 · 发布待核实`};});
}
export const responsibilityText=r=>r?.state==='verified'?(r.name?r.name+' · ':'')+r.memberId:({restricted:'受限',unassigned:'未分配',conflict:'待核实',unknown:'未记录'})[r?.state]||'未记录';
const responsibilityDetail=r=>[responsibilityText(r),r?.reason,r?.source?'来源：'+r.source+' / '+r.reference:'',r?.at?'记录时间：'+date(r.at):''].filter(Boolean).join(' · ');
export function channelsHtml(p,compact=false){const groups=channelSummary(p),total=groups.reduce((n,g)=>n+g.rows.length,0);return objectChannelSummaryHtml({objectId:p.itemCode,compact,totalLabel:groups.length?`${groups.length}平台 · ${total}店`:'关联待核实',items:[...groups.slice(0,2).map(g=>platformName(g.platform)+' '+g.rows.length),...(groups.length>2?['其他 +'+(groups.length-2)]:[])],detail:'统计已关联平台和店铺，不代表已上架或在售；展开查看全部状态和责任。'});}
const actions=[{groups:[{key:'read',label:'只读操作',items:[{key:'detail',label:'查看商品 / SKU',href:route},{key:'retry-images',label:'重试图片'}]}]}];
export const profitText=p=>{const v=p.estimatedProfit;return !v||v.min==null?'待计算':price(v.min)+(v.min!==v.max?'–'+price(v.max):'')+'%'+(v.status==='partial'?'（部分 '+v.covered+'/'+v.total+'）':'');};
export function productModules(p) {
 const labels=[['images','图片制作','product'],['video','视频制作','playCircle'],['listing','商品上架','arrowUp'],['operations','商品运营','analysis']];
 return labels.map(([key,label,icon])=>{let status='待核实',tone='neutral',detail='暂无可信业务状态；本轮不开放执行。';
  if(key==='images'&&p.status){status=p.status;detail='来源：ERP MIWA Design Flow明确状态；不按素材数量推断完成。';tone=/^(Completed|Approved|已完成|已确认)$/.test(status)?'success':/^(Failed|Error|失败|异常)$/.test(status)?'danger':/^(Pending|Running|In Progress|待处理|处理中)$/.test(status)?'warning':'neutral';}
  if(key==='images'&&p.imageProduction?.version>0){const v=p.imageProduction;status=({pending:'待制作',in_progress:'制作中',awaiting_confirmation:'待确认',completed:'已完成'})[v.progress]||'待核实';tone=v.readiness.generic.usable?'success':'neutral';detail=v.readiness.stale?'扫描或连接已过期，请重新核验':v.readiness.generic.usable?'当前成品已确认并满足通用图片条件':'成品确认与平台图片条件分别核验';}
  if(key==='listing'){const count=p.channels.filter(c=>c.publication==='verified').length;
   if(p.channels.some(c=>c.publication==='failed')){status='存在发布异常';tone='danger';}
   else if(count){status=count+'店有已核实发布记录';tone='neutral';}
   detail='历史发布不等于当前可售；缺少明确目标店铺时不推断全部或部分完成。';}
  return {key,label,icon,status,tone,detail,responsibility:p.responsibilities?.[key],action:'module'};});
}
export const projection=p=>({layout:'media-aside',readOnly:true,objectId:p.id,metricsColumns:2,subtitle:[p.category||'分类未记录','SKU '+p.skuCount,p.brand].filter(Boolean).join(' · '),
  relations:[{label:'选品人',person:responsibilityText(p.selectionContributor),detail:responsibilityDetail(p.selectionContributor)}],
  modules:productModules(p),channelsHtml:channelsHtml(p),metrics:[{label:'采购价 CNY',value:price(p.purchasePriceCny)},{label:'ERP库存',value:stock(p)},{label:'在售价格 JPY',value:range(p)},{label:'预计利润率',value:profitText(p)}],
  time:'建档 '+date(p.createdAt)+' · JST',relatedHref:p.selectionId?'#/product-home?view=entry&id='+encodeURIComponent(p.selectionId):null});
const card={variant:'product',number:p=>p.itemCode,title:p=>p.name,href:route,detailLabel:'查看正式商品',visual:()=>'<span>暂无图片</span>',mediaAction:'image',business:projection,actions};
const fields=[
  {key:'product',label:'商品',width:300,renderHtml:p=>`<div class="miwa-product-list-identity"><button class="miwa-product-thumbnail" type="button" data-object-action="image" data-object-id="${esc(p.id)}" aria-label="查看商品图片">暂无图片</button><a href="${esc(route(p))}"><strong>${esc(p.itemCode)}</strong><br>${esc(p.name)}</a></div>`},
  {key:'sku',label:'SKU',width:60,value:p=>p.skuCount},{key:'owner',label:'选品人',width:95,value:p=>responsibilityText(p.selectionContributor),fullValue:p=>responsibilityDetail(p.selectionContributor)},
  {key:'progress',label:'业务进度',width:280,renderHtml:p=>businessModulesHtml(projection(p))},{key:'images',label:'图片制作',width:85,value:p=>p.status||'待核实'},{key:'channels',label:'销售渠道',width:210,renderHtml:p=>channelsHtml(p,true)},
  {key:'profit',label:'预计利润率',width:140,value:profitText},{key:'sale',label:'售价 JPY',width:105,value:range},{key:'stock',label:'ERP库存',width:90,value:stock},
  {key:'category',label:'分类',value:p=>p.category||'未记录'},{key:'brand',label:'品牌',value:p=>p.brand||'未记录'},
  {key:'purchase',label:'采购价 CNY',value:p=>price(p.purchasePriceCny)},{key:'listing',label:'商品上架',value:p=>p.progress.listing==='verified'?'已有核实发布记录':'待核实'},
  {key:'operations',label:'商品运营',value:()=> '待核实'},{key:'created',label:'建档 JST',value:p=>date(p.createdAt)},
  {key:'selection',label:'原选品',renderHtml:p=>p.selectionId?`<a href="#/product-home?view=entry&id=${esc(p.selectionId)}">${esc(p.selectionNumber||'查看原选品')}</a>`:'未关联或无访问权'}];
const defaults=['product','sku','owner','progress','channels','purchase','sale','profit','stock'];
export async function initErpProductCatalog(host,{id='',api=aioneApi}={}) {
  const abort=new AbortController(),signal=abort.signal;
  window.addEventListener('hashchange',()=>abort.abort(),{once:true,signal});
  host.classList.add('sw','sp');host.replaceChildren();
  const heading=document.createElement('div'),message=document.createElement('p'),content=document.createElement('div');message.setAttribute('role','status');
  host.append(heading,message,content);
  renderPageHeader(heading,{title:id?'正式商品 · '+id:'商品一览',description:'ERP正式商品只读 · 价格、库存及渠道均以可核实来源为准；商品编辑、导入及平台执行未开放；AIONE互动沿用原有权限',actions:[{key:'refresh',label:'刷新'},{key:'columns',label:'列设置'}]});
  const request=async path=>api('/api/v1/selection-workspace/catalogue'+path,{signal:AbortSignal.any([signal,AbortSignal.timeout(20000)])});
  const images=createArtworkImages({api:request,signal,imageLabel:'ERP代表图 · 只读',base:{portal:host},on:(el,event,fn)=>el.addEventListener(event,fn,{signal})});
  let rows=[],generation=0,workspace,batch,columns=defaults,queryAbort;
  const identity=await api('/api/v1/me',{signal});
  function interactions(){for(const node of content.querySelectorAll('article[data-object-id],tr[data-object-id]')){const p=rows.find(p=>p.id===node.dataset.objectId),target=node.querySelector(node.matches('article')?'footer':'.miwa-table-actions>div');if(!p||!target)continue;mountObjectInteractions(target,{object:Object.assign(p,{selectionNo:p.itemCode}),personId:identity.personId,href:route(p),unifiedMenu:true,directCommunication:node.matches('article'),compactList:node.matches('tr'),api:(suffix,method='GET',body)=>api('/api/v1/selection-workspace/catalogue/products/'+encodeURIComponent(p.itemCode)+'/interactions'+suffix,{method,...(body?{body:JSON.stringify(body)}:{}),signal})});}}
  const pref='miwa-aione:erp-product-columns:v1';
  try{const saved=JSON.parse(localStorage.getItem(pref)||'null');if(Array.isArray(saved)&&saved.length&&saved.every(k=>fields.some(f=>f.key===k)))columns=saved;}catch{/* preference only */}
  function thumbs(){const tasks=[];for(const node of content.querySelectorAll('[data-object-id]')){if(!node.matches('article,tr'))continue;const p=rows.find(p=>p.id===node.dataset.objectId),el=node.querySelector('.sp-image,.miwa-product-thumbnail');if(p?.assets[0]&&el)tasks.push({p,a:p.assets[0],el});}void images.loadThumbs(tasks);}
  function render(){
    if(!workspace)return;
    workspace.hideState();const state=workspace.getState();batch?.setItems(rows);
    if(state.view==='card')renderObjectCards(workspace.getViewHost('card'),rows,card);
    else{const t=workspace.getTableNodes('list');renderObjectList(t.head,t.body,rows,{density:'compact',selectionColumn:!!batch,fields:columns.map(k=>fields.find(f=>f.key===k)),actions,actionWidth:160});}
    for(const node of workspace.getViewHost(state.view).querySelectorAll('article[data-object-id],tr[data-object-id]')){
      const p=rows.find(p=>p.id===node.dataset.objectId);if(p)batch?.mount(p,node.querySelector(state.view==='card'?'header':'[data-table-selection]'));
    }
    interactions();thumbs();
  }
  const retry=(error)=>{if(signal.aborted)return;if(id)content.replaceChildren();message.textContent=error.name==='TimeoutError'?'请求超时，请重试。':error.message;const b=document.createElement('button');b.textContent='重试';b.onclick=load;message.append(b);workspace?.showError('ERP商品读取失败',message.textContent);};
  async function load(){
    const current=++generation;queryAbort?.abort();queryAbort=new AbortController();message.textContent='正在读取ERP商品…';workspace?.showLoading();
    try{
      const state=workspace?.getState(),params=new URLSearchParams({q:state?.query||'',page:String((state?.page||1)-1),pageSize:'24',sort:state?.sort||'code',category:state?.filters.category||'',brand:state?.filters.brand||''});
      const data=await api('/api/v1/selection-workspace/catalogue/products'+(id?'/'+encodeURIComponent(id):'?'+params),{signal:AbortSignal.any([signal,queryAbort.signal,AbortSignal.timeout(20000)])});
      if(current!==generation||signal.aborted)return;
      rows=(id?[data.product]:data.items).map(p=>({...p,id:p.itemCode}));
      message.textContent='ERP只读快照 · '+date(data.sync.sourceCapturedAt)+' JST · 不代表平台实时在售';
      if(id){renderDetail(rows[0]);return;}
      workspace.setFilterOptions('category',data.facets.categories,state.filters.category);workspace.setFilterOptions('brand',data.facets.brands,state.filters.brand);
      render();workspace.setRemoteCount(data.total,rows.length);
      if(!rows.length)workspace.showEmpty(state.query?'没有符合条件的商品':'当前权限范围内暂无正式商品');
    }catch(error){if(current===generation&&error.name!=='AbortError')retry(error);}
  }
  function renderDetail(p){
    content.innerHTML='<a href="#/product-home?view=products">← 商品一览</a><div class="miwa-product-read-detail"><div data-product-summary></div><section><p data-product-facts></p><h2>正式SKU与规格</h2><div class="miwa-table-wrap"><table><thead></thead><tbody></tbody></table></div></section></div>';
    renderObjectCards(content.querySelector('[data-product-summary]'),[p],card);
    content.querySelector('[data-product-facts]').textContent='ERP身份：'+(p.itemId||'未记录')+' · 材质：'+(p.material||'未记录')+' · 库存单位：'+(p.unit||'未记录');
    renderObjectList(content.querySelector('thead'),content.querySelector('tbody'),p.skus.map(s=>({...s,id:s.itemCode})),{fields:[{key:'itemCode',label:'正式SKU'},{key:'name',label:'名称'},{key:'attributes',label:'规格',value:s=>s.attributes.map(a=>a.name+'：'+a.value).join(' / ')||'未记录'},{key:'cost',label:'采购价 CNY',value:s=>price(s.purchasePriceCny)},{key:'stock',label:'ERP库存',value:stock}]});interactions();thumbs();
  }
  function renderListing(body,p){
    const note=document.createElement('p');note.textContent='目标店铺及任务进度待核实；历史发布不代表任务完成。';body.append(note);
    for(const c of p.channels){const row=document.createElement('section'),title=document.createElement('strong'),person=document.createElement('p'),evidence=document.createElement('p');title.textContent=platformName(c.platform)+' · '+(c.storeName||'店铺名称待核实');person.textContent='上架负责人：'+responsibilityDetail(c.listingResponsibility);evidence.textContent=c.publication==='failed'?'已有发布异常，具体任务及原因待核实':c.publication==='verified'?'存在历史发布证据 · '+date(c.verifiedAt)+'；当前任务验收状态待核实':'无已核实执行回执';row.append(title,person,evidence);body.append(row);}
  }
  function renderChannels(body,p){
    const container=document.createElement('div');container.dataset.channelGroups='';body.append(container);
    if(!p.channels.length){container.textContent='尚无已核实渠道关联；不代表未上架或未接入。';return;}
    for(const g of channelSummary(p)){const title=document.createElement('h3');title.textContent=platformName(g.platform)+' · '+g.rows.length+'店';container.append(title);
      for(const c of g.rows){const row=document.createElement('section'),h=document.createElement('strong'),text=document.createElement('p'),operator=document.createElement('p'),safe=productSaleUrl(c.url,c.platform);
        if(safe){const link=document.createElement('a');link.href=safe;link.target='_blank';link.rel='noopener noreferrer';link.textContent=(c.storeName||'店铺名称待核实')+' ↗';h.append(link);}else{h.textContent=(c.storeName||'店铺名称待核实')+' · 链接待核实';}
        text.textContent=publication(c.publication)+' · '+(c.saleState==='active'?'已核实在售':c.saleState==='inactive'?'已核实停售':'当前可售待核实')+' · '+(c.saleState==='active'&&c.prices.length?c.prices.map(v=>price(v.amount)+' '+v.currency).join(' / '):'售价未核实')+' · 预计利润率 '+profitText(c);
        operator.textContent='运营负责人：'+responsibilityDetail(c.operationsResponsibility);row.append(h,text,operator);
        const extra=document.createElement('details'),label=document.createElement('summary'),facts=document.createElement('p');label.textContent='外部编号、SKU及核实时间';
        facts.textContent='外部编号：'+(c.externalId||'未记录')+' · 发布核实：'+date(c.verifiedAt)+' · 在售核实：'+date(c.saleVerifiedAt)+' · SKU：'+(c.skuMappings?.map(m=>m.itemCode+' → '+(m.externalSku||m.sellerSku||'未记录')+'（'+(m.verified?'已核实':'待核实')+'）').join('；')||'待核实');extra.append(label,facts);row.append(extra);container.append(row);
      }
    }
  }
  if(!id) workspace=createUniversalWorkspace(content,{pageId:'erp-formal-products',title:'正式商品',description:'每件ERP商品一张卡片；SKU与店铺关系保留在同一对象。',toolbarMode:'adaptive',views:['card','list'],pageSize:24,allowImport:false,allowExport:false,filters:[{key:'category',label:'分类'},{key:'brand',label:'品牌'}],sortOptions:[{value:'code',label:'货号'},{value:'name',label:'名称'},{value:'created',label:'建档时间'}],onStateChange:(_s,reason)=>{if(['view','columns','responsive'].includes(reason))render();else void load();}});
  if(workspace){batch=createWorkspaceBatchSelection(workspace.section.querySelector('.miwa-universal-workspace__toolbar'),{alwaysVisible:true,label:'复制所选链接',onConfirm:async records=>{await navigator.clipboard.writeText(records.map(p=>location.origin+'/'+route(p)).join('\n'));message.textContent='所选链接已复制，访问仍需本人权限。';},onChange:render});workspace.adaptive?.attachBatch();}
  heading.querySelector('[data-page-action=refresh]').onclick=load;
  const cols=heading.querySelector('[data-page-action=columns]');cols.hidden=!!id;cols.onclick=()=>openColumnEditor(host,Object.fromEntries(fields.map(f=>[f.key,f.label])),columns,async next=>{columns=next;try{localStorage.setItem(pref,JSON.stringify(next));}catch{/* preference only */}render();},retry);
  content.addEventListener('click',async event=>{
    const target=event.target.closest('[data-object-action]');if(!target)return;
    const p=rows.find(p=>p.id===target.dataset.objectId);if(!p)return;
    if(target.dataset.objectAction==='module'){if(target.dataset.module==='images'&&p.imageProduction){location.hash='#/product-home?view=images&scope=manual&item='+encodeURIComponent(p.itemCode);return;}const module=productModules(p).find(m=>m.key===target.dataset.module);openObjectReadPopover(target,module.label,body=>{const state=document.createElement('p'),detail=document.createElement('p'),person=document.createElement('p');state.textContent=module.status;detail.textContent=module.detail;person.textContent='业务责任：'+responsibilityDetail(module.responsibility);body.append(state,detail);if(['images','video'].includes(module.key))body.append(person);else if(module.key==='listing')renderListing(body,p);else renderChannels(body,p);},{signal});return;}
    if(target.dataset.objectAction==='channels'){openObjectReadPopover(target,'销售渠道 · 全部关联店铺',body=>renderChannels(body,p),{signal});return;}
    if(target.dataset.objectAction==='image'&&p.assets.length)void images.lightbox(p,0,p.assets);
    if(target.dataset.objectAction==='retry-images')thumbs();
    if(target.dataset.objectAction==='copy'){try{await navigator.clipboard.writeText(location.origin+'/'+route(p));message.textContent='商品链接已复制；访问仍需本人权限。';}catch{message.textContent='复制失败，请从地址栏复制商品详情链接。';}}
  },{signal});
  await load();
}
