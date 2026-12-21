import {businessModulesHtml} from '../components/object-presenter.js';
import {pinBusinessWorkspaceHeader} from '../components/business-workspace-header.js';
import {selectionCardProjection} from '../services/selection-card-projection.js';
import {readSelectionResource, createSelectionThumbnails} from '../services/selection-load.js';
import {mountObjectInteractions} from '../components/object-interactions.js';
import {selectionBusinessPhases, selectionPhaseFor} from '../config/selection-business-progress.js';
import {renderBusinessProgress} from '../components/flow-component.js';
import {openSelectionPermissions} from './selection-permission-dialog.js';
import {fieldInput} from '../components/selection-field-input.js';
import {openColumnEditor} from './selection-column-editor.js';
import {aioneApi,aioneDownload} from '../services/aione-api-client.js';
import {createObjectWorkspace} from '../components/universal-workspace.js';
import {enhancePageHeader} from '../components/page-header.js';
import {openMemberAssignment} from '../components/member-assignment-dialog.js';
import {openWorkbookIntake} from '../components/workbook-intake-dialog.js';
import {openPageHelp} from '../components/page-help.js';
import {renderContributionBenefits} from '../data/contribution-benefits.js';
import {announceWorkItemsChanged} from '../services/work-attention-service.js';
import {modal} from '../../preview/workspace-v11/dialog.js';
import {selectionHelp} from '../data/selection-help.js';

const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const route=r=>'#/product-home?view=entry&id='+encodeURIComponent(r.id);
const date=v=>v?new Date(v).toLocaleString('zh-CN',{timeZone:'Asia/Tokyo',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit'}):'—';
const stages=(count)=>['选品与录入','图片制作','视频制作','商品上架','商品运营'].map((label,i)=>({key:String(i),label,...(i===0?{children:selectionBusinessPhases.map(p=>({...p,count:count(p)})),childrenLabel:'选品业务 · 调研按需进行，样品测试由采购岗位负责'}:{})}));
export function renderSelectionLoading(host){
  host.classList.add('sw','sp');
  host.innerHTML='<header class="pw-heading miwa-page-help-heading" data-selection-heading><div class="miwa-page-heading__primary"><h1>选品与录入</h1><button class="miwa-object-primary sw-primary" data-intake>1688批量导入</button><a href="#/product-home?view=entry&new=1">手动新增</a></div><div class="miwa-page-heading__help"></div></header><div data-business-progress></div><nav class="miwa-workspace-tabs miwa-workspace-tabs--underline" aria-label="选品工作视图"></nav><p data-pool-message role="status" aria-live="polite"></p><div data-selection-objects></div>';
  renderBusinessProgress(host.querySelector('[data-business-progress]'),stages(()=> '…'),{activeKey:'0',variant:'chevron'});
  const tabs=host.querySelector('nav');
  for(const label of ['我的选品','待认领','全部选品']){const b=document.createElement('button');b.textContent=label+' · …';b.disabled=true;tabs.append(b);}
  host.querySelector('[data-intake]').disabled=true;
  host.querySelector('[role=status]').textContent='正在读取选品资料…';
}

// One collection of existing selection objects. The entry workspace and save services are unchanged.
export async function initSelectionPool(host,options={}) {
  const base='/api/v1/selection-workspace/pool';
  const api=options.api||((path,method='GET',body,request={})=>aioneApi(base+path,{...request,method,...(body?{body:JSON.stringify(body)}:{})}));
  const workspaceApi=options.workspaceApi||aioneApi;
  let detailBoot,columns,filteredRows=[],rows=[],scope=options.initialScope==='pool'?'pending':options.initialScope||'mine',busy=false,disposed=false,dataLoaded=false;
  const abort=new AbortController(),signal=abort.signal;
  const read=fn=>readSelectionResource(fn,{signal});
  window.addEventListener('hashchange',()=>{disposed=true;abort.abort();},{once:true,signal});
  host.classList.add('sw','sp');
  renderSelectionLoading(host);
  const heading=host.querySelector('header'),helpers=host.querySelector('.miwa-page-heading__help'),tabs=host.querySelector('nav'),status=host.querySelector('[role=status]');
  pinBusinessWorkspaceHeader(host,{nodes:[heading,host.querySelector('[data-business-progress]'),tabs,status],signal});
  const helpActions=[];
  for(const [kind,label,icon] of [['guide','操作指南','knowledge'],['videos','视频教程','playCircle'],['benefits','积分与收益','wallet']]){
    const button=document.createElement('button');button.textContent=label;helpers.append(button);helpActions.push({button,icon});
    button.onclick=()=>{if(kind==='benefits'){const d=modal(label);renderContributionBenefits(d.querySelector('[data-dialog-body]'));}else openPageHelp({modal,content:selectionHelp,kind});};
  }
  enhancePageHeader(heading,{helpActions});
  heading.querySelector('[data-intake]').disabled=true;
  status.textContent='正在读取选品资料…';
  function retryError(error,retry){
    if(disposed)return;
    status.textContent='选品读取失败：'+error.message+' ';
    const button=document.createElement('button');button.textContent='重试';button.onclick=()=>{button.disabled=true;void retry();};status.append(button);
  }
  let boot;
  try{[boot,detailBoot]=await Promise.all([
    read(signal=>api('/bootstrap','GET',undefined,{signal})),
    read(signal=>workspaceApi('/api/v1/selection-workspace/bootstrap',{signal}))
  ]);}catch(error){retryError(error,()=>{abort.abort();return initSelectionPool(host,options);});return;}
  if(disposed)return;
  const me=boot.identity.memberId,g=boot.permissions;
  const thumbnails=createSelectionThumbnails({host,base,load:options.imageUrl,signal});
  heading.querySelector('[data-intake]').disabled=false;
  heading.querySelector('[data-intake]').hidden=!g.collect;
  heading.querySelector('[data-intake]').onclick=()=>openWorkbookIntake({modal,onApplied:load});
  let workspace;
  const archiveMatches=r=>workspace?.getState().filters.archive==='archived'?!!r.archivedAt:!r.archivedAt;
  const visible=r=>archiveMatches(r)&&(scope==='mine'?r.owner===me:scope==='pending'?!r.owner&&r.claimState==='pending':true);
  const mutable=r=>!r.archivedAt&&!['submitted','submitting'].includes(r.status);
  const canClaim=r=>mutable(r)&&!r.owner&&r.claimState==='pending';
  const mine=r=>r.owner===me;
  const canReturn=r=>mutable(r)&&!r.itemCode&&(mine(r)||g.manage)&&!!r.owner;
  const canAssign=r=>g.assign&&mutable(r);
  const canEdit=r=>mutable(r)&&(mine(r)||g.manage);
  const source=r=>r.source?.url||r.data?.sourceUrl||'';
  const price=(r,key)=>r.pricing?.status==='estimated'&&Number(r.data?.custom_实际售价)>0?r.pricing.results?.[key]??null:null;
  const taskSource=r=>r.taskSource==='assigned'?'分配选品':r.taskSource==='autonomous'?'自主选品':'';
  const projection=r=>selectionCardProjection(r,{route:mine(r)||g.manage?route(r):'',date});
  const relation=(r,index)=>{const f=projection(r).relations[index];return [f.channel,f.person|| (index===2?'待认领':'未记录')].filter(Boolean).join(' · ');};
  const fields=[{key:'selectionNo',label:'选品编号',value:r=>r.selectionNo},
    {key:'item_code',label:'正式货号',value:r=>projection(r).identifier},
    {key:'discovery',label:'商品发现',value:r=>relation(r,0)},
    {key:'sourcing',label:'找同款',value:r=>relation(r,1),link:r=>projection(r).relations[1].url},
    {key:'owner',label:'资料录入',value:r=>r.owner||'待认领'},
    {key:'modules',label:'录入进度',width:320,value:()=>'',renderHtml:r=>businessModulesHtml(projection(r),mine(r)||g.manage?route(r):'')},
    {key:'cost',label:'采购价 CNY',value:r=>projection(r).metrics[0].value},
    {key:'price',label:'实际售价 JPY',value:r=>projection(r).metrics[1].value},
    {key:'margin',label:'预计利润率',value:r=>projection(r).metrics[2].value},
    {key:'createdAt',label:'选品时间',width:145,value:r=>date(r.createdAt)},
    {key:'taskSource',label:'任务来源',value:taskSource}];
  const actions=[{key:'claim',label:'认领',visible:canClaim},
    {key:'assign',label:'分配',icon:'talent',visible:canAssign},{groups:[{key:'business',label:'业务操作',items:[{key:'return',label:'取消认领／转回待认领',visible:canReturn},
    {key:'archive',label:'归档',visible:canEdit},
    {key:'restore',label:'恢复',visible:r=>(g.manage||mine(r))&&!!r.archivedAt}]}]}];
  const extraFields=[{key:'item_group',label:'商品分类',value:r=>r.data?.item_group},
    {key:'cost',label:'采购价(CNY)',value:r=>r.data?.custom_单个采购价},
    {key:'price',label:'实际售价',value:r=>r.data?.custom_实际售价},
    {key:'profit',label:'预计利润',value:r=>price(r,'custom_运营后毛利润')},
    {key:'margin',label:'预计毛利率',value:r=>price(r,'custom_运营后毛利率')},
    {key:'sourceUrl',label:'采购链接',value:source,link:source},
    {key:'selectionRationale',label:'选品依据',value:r=>r.data?.selectionRationale},
    {key:'operatingStrategy',label:'运营策略',value:r=>r.data?.operatingStrategy},
    {key:'sourcePlatform',label:'来源',value:r=>r.source?.platform}, {key:'brand',label:'品牌',value:r=>r.data?.brand}, {key:'custom_库存类型',label:'库存类型',value:r=>r.data?.custom_库存类型},
    {key:'suggestion',label:'建议售价',value:r=>price(r,'custom_目标毛利率达标售价')}, {key:'status',label:'选品状态',value:r=>r.status}, {key:'erpStatus',label:'ERP处理状态',value:r=>r.stage.label},
    {key:'totalCost',label:'预计销售总成本',value:r=>r.totalCost}, {key:'operationRate',label:'运营费率',value:r=>r.operationRate}];
  const columnFields=[{key:'image',label:'商品图片',value:()=>'',renderHtml:()=>'<span data-selection-image>—</span>'},{key:'item_name',label:'商品',value:r=>r.title},...fields,...extraFields.filter(f=>!fields.some(existing=>existing.key===f.key))];
  columns=columnFields.filter(f=>!extraFields.includes(f)).map(f=>f.key);
  if(detailBoot.preferences?.columns?.length){const aliases={selector:'discovery',stage:'modules',nextAction:'modules',referencePrice:'cost'};columns=[...new Set(detailBoot.preferences.columns.map(k=>aliases[k]||k))];}
  const listFields=columnFields.filter(f=>columns.includes(f.key));
  const getDetailBoot=async()=>detailBoot||=(await workspaceApi('/api/v1/selection-workspace/bootstrap'));
  async function batchAction(action,records,patch){
    if(!records.length)return false;
    if(records.length>100)throw Error('一次最多处理100条，请缩小范围');
    if(action!=='edit'&&!confirm(`确认对 ${records.length} 条执行${{archive:'归档',restore:'恢复',submit:'提交ERP',copy:'复制为新草稿',delete:'删除'}[action]||action}？`))return false;
    await workspaceApi('/api/v1/selection-workspace/batch',{method:'POST',body:JSON.stringify({action,items:records.map(r=>({id:r.id,version:r.version})),...(patch?{patch}:{})})});
    announceWorkItemsChanged({reason:'selection-business'});await load();return true;
  }
  async function editBatch(records){
    const config=await getDetailBoot();
    return new Promise(resolve=>{const d=modal('批量编辑'),body=d.querySelector('[data-dialog-body]');
      body.innerHTML='<select aria-label="批量编辑字段"></select><div data-value></div><button data-save>保存</button><p role="status"></p>';
      const key=body.querySelector('select'),fields=config.fields.filter(f=>f.id!=='item_code'&&!f.readOnly&&!f.presentationOnly);
      key.innerHTML=fields.map(f=>`<option value="${esc(f.id)}">${esc(f.label)}</option>`).join('');
      const render=()=>body.querySelector('[data-value]').innerHTML=fieldInput(fields.find(f=>f.id===key.value),'');key.onchange=render;render();let saved=false;
      body.querySelector('[data-save]').onclick=async e=>{e.target.disabled=true;try{await batchAction('edit',records,{[key.value]:body.querySelector('[data-field]').value});saved=true;d.close();}catch(error){body.querySelector('[role=status]').textContent=error.message;}finally{e.target.disabled=false;}};
      d.addEventListener('close',()=>resolve(saved),{once:true});
    });
  }
  async function configureColumns(){
    const config=await getDetailBoot();
    openColumnEditor(host,Object.fromEntries(columnFields.map(f=>[f.key,f.label])),columns,async keys=>{
      columns=keys;await workspaceApi('/api/v1/selection-workspace/preferences',{method:'PUT',body:JSON.stringify({...config.preferences,columns:keys})});
      listFields.splice(0,listFields.length,...keys.map(k=>columnFields.find(f=>f.key===k)).filter(Boolean));workspace.setItems(rows);
    },e=>{status.textContent=e.message;});
  }
  // Reuse existing per-member preferences when moving to the shared workspace.
  const pageId='selection.pool.'+me;
  try{const key='miwa-aione:workspace-pref:v2:'+pageId;if(!localStorage.getItem(key)){
    const columns=Number(localStorage.getItem('selection.pool.'+me+'.columns'));
    const view=localStorage.getItem('selection.pool.'+me+'.mode');
    localStorage.setItem(key,JSON.stringify({cardColumns:[2,3,4,6,8].includes(columns)?columns:6,view:view==='list'?'list':'card'}));
  }}catch{/* Optional preferences */}
  workspace=createObjectWorkspace(host.querySelector('[data-selection-objects]'),{
    defaultSort:'newest',pageId,title:'',description:'',toolbarMode:'adaptive',views:['card','list'],cardColumns:[2,3,4,6,8],defaultCardColumns:6,pagination:true,pageSize:24,
    allowImport:!!g.collect,allowExport:true,onImportRequest:()=>importTemplate(),onExportRequest:()=>exportRecords(),
    moreActions:[...(g.configureGrants?[{key:'grants',label:'负责人授权',onClick:()=>openSelectionPermissions({host,api,load,esc,guarded:fn=>async()=>{try{return await fn();}catch(e){status.textContent=e.message;}}}).catch(e=>status.textContent=e.message)}]:[]),...(g.collect?[{label:'导入原有录入模板',onClick:()=>importTemplate()}]:[]),{label:'显示列设置',onClick:()=>configureColumns().catch(e=>status.textContent=e.message)},{label:'导出完整录入资料 Excel',onClick:()=>exportDetails('xlsx')},{label:'导出完整录入资料 CSV',onClick:()=>exportDetails('csv')}],
    searchPlaceholder:'搜索选品编号、货号、商品或人员',searchText:r=>[r.selectionNo,r.itemCode,r.title,r.selectorName,r.ownerName,r.owner].join(' '),
    filters:[{key:'phase',label:'业务流程',type:'hidden'},{key:'platform',label:'来源平台',options:[]},{key:'category',label:'分类',options:[]},{key:'owner',label:'负责人',options:[]},{key:'selector',label:'原始选品人',options:[]},{key:'from',label:'开始日期（JST）',type:'date'},{key:'to',label:'结束日期（JST）',type:'date'},{key:'minMargin',label:'最低利润率',type:'number'},{key:'stage',label:'业务阶段',options:[]},{key:'archive',label:'归档',options:[{value:'active',label:'未归档'},{value:'archived',label:'已归档'}],value:'active'}],
    filterItem:(r,s)=>visible(r)&&(!s.filters.platform||r.source?.platform===s.filters.platform)&&(!s.filters.category||r.data?.item_group===s.filters.category)&&(!s.filters.owner||r.owner===s.filters.owner)&&(!s.filters.selector||r.selector===s.filters.selector)&&(!s.filters.from||r.businessDate>=s.filters.from)&&(!s.filters.to||r.businessDate<=s.filters.to)&&(s.filters.minMargin===''||(r.margin!=null&&r.margin>=Number(s.filters.minMargin)))&&(!s.filters.phase||selectionPhaseFor(r)===s.filters.phase)&&(!s.filters.stage||r.stage.code===s.filters.stage)&&(!s.filters.archive||(s.filters.archive==='archived'?!!r.archivedAt:!r.archivedAt)),
    sortOptions:[...['itemCode','cost','suggestion','profit','margin'].map(field=>({value:field,label:({itemCode:'货号',cost:'采购价',suggestion:'建议售价',profit:'利润',margin:'利润率'})[field],field,type:field==='itemCode'?'text':'number',direction:'desc'})),{value:'newest',label:'最近添加',field:'createdAt',type:'date',direction:'desc'},{value:'number',label:'选品编号',field:'selectionNo'},{value:'title',label:'商品名称',field:'title'},{value:'price',label:'采购参考价',field:'referencePrice',type:'number'}],
    card:{variant:'product',href:r=>mine(r)||g.manage?route(r):'',number:r=>r.selectionNo,business:r=>selectionCardProjection(r,{route:mine(r)||g.manage?route(r):'',assign:canAssign(r)?{key:'assign',label:'分配',icon:'talent'}:null,claim:canClaim(r)?{key:'claim',label:'认领'}:null,date}),density:'compact',naturalHeight:true,adaptiveFields:true,hideMissingImage:true,image:r=>r.imageUrl,title:r=>r.title,type:()=>'',state:r=>r.stage.label,metaFields:[{label:"来源",value:r=>r.source?.platform||"手动"},...fields.filter(f=>f.key!=="selectionNo"&&f.key!=="item_code")],actions:actions.filter(a=>a.key!=='assign'&&a.key!=='claim')},
    list:{fields:listFields,actions,density:'compact',actionWidth:310},
    mountActions:({item,host})=>{thumbnails.mount(item,host.closest('[data-object-id]'));return mountObjectInteractions(host,{modal,object:item,personId:me,href:route(item),unifiedMenu:true,directCommunication:true,api:(path,method='GET',body)=>api('/records/'+encodeURIComponent(item.id)+'/interactions'+path,method,body)});},
    batch:{alwaysVisible:true,requireAllEligible:true,canSelect:r=>canClaim(r)||canAssign(r)||canReturn(r)||mine(r)||g.manage,canConfirm:g.assign?canAssign:canClaim,label:g.assign?'分配':'认领',onConfirm:records=>g.assign?assign(records):act('claim',records),
      secondaryActions:[{key:'copy',label:'复制',canConfirm:r=>mine(r)||g.manage,onConfirm:rs=>batchAction('copy',rs)},...(detailBoot.identity.admin?[{key:'delete',label:'删除',canConfirm:canEdit,onConfirm:rs=>batchAction('delete',rs)}]:[]),...(g.assign?[{key:'claim',label:'认领',canConfirm:canClaim,onConfirm:rs=>act('claim',rs)}]:[]),{key:'return',label:'转回待认领',canConfirm:canReturn,onConfirm:rs=>act('return',rs)},{key:'edit',label:'批量编辑',canConfirm:canEdit,onConfirm:editBatch},{key:'archive',label:'归档',canConfirm:canEdit,onConfirm:rs=>batchAction('archive',rs)},{key:'restore',label:'恢复',canConfirm:r=>(g.manage||mine(r))&&!!r.archivedAt,onConfirm:rs=>batchAction('restore',rs)},...(options.allowFinalization?[{key:'submit',label:'提交ERP',canConfirm:r=>canEdit(r)&&r.status==='confirmed',onConfirm:rs=>batchAction('submit',rs)}]:[])]},
    onVisibleItems:items=>{filteredRows=items;host.querySelector('[data-selection-archive]')?.setAttribute('aria-pressed',String(workspace?.getState().filters.archive==='archived'));drawTabs();drawStages();},
  });
  const archiveButton=document.createElement('button');archiveButton.type='button';archiveButton.dataset.selectionArchive='';archiveButton.textContent='已归档';archiveButton.setAttribute('aria-pressed',String(workspace.getState().filters.archive==='archived'));tabs.append(archiveButton);
  archiveButton.onclick=()=>{const active=workspace.getState().filters.archive!=='archived';archiveButton.setAttribute('aria-pressed',String(active));workspace.setFilter(active?'archived':'active','archive');};
  function drawStages(){
    const nodes=stages(phase=>dataLoaded?rows.filter(r=>visible(r)&&selectionPhaseFor(r)===phase.key).length:'…');
    renderBusinessProgress(host.querySelector('[data-business-progress]'),nodes,{activeKey:'0',activeChild:workspace.getState().filters.phase,variant:'chevron',onSelect:key=>workspace.setFilter(workspace.getState().filters.phase===key?'':key,'phase')});
  }

  function drawTabs(){
    const archive=tabs.querySelector('[data-selection-archive]');
    tabs.replaceChildren();
    for(const [key,label] of [['mine','我的选品'],['pending','待认领'],['all','全部选品']]){
      const button=document.createElement('button');button.dataset.selectionScope=key;button.classList.toggle('is-active',scope===key);
      const count=rows.filter(r=>archiveMatches(r)&&(key==='all'||(key==='mine'?r.owner===me:!r.owner&&r.claimState==='pending'))).length;
      button.textContent=label+' · '+(dataLoaded?count:'…');button.setAttribute('aria-pressed',String(scope===key));
      button.onclick=()=>{scope=key;workspace.batch?.reset();workspace.setItems(rows);};tabs.append(button);
    }
    if(archive)tabs.append(archive);
  }
  async function load(){
    workspace.showLoading();status.textContent='正在读取选品资料…';const collected=[];let total=0;
    do{const page=await read(signal=>api('/records?scope=all&limit=100&offset='+collected.length,'GET',undefined,{signal}));total=page.total;collected.push(...page.items);if(!page.items.length&&collected.length<total)throw Error('列表读取不完整，请重试');}while(collected.length<total);
    if(disposed)return;
    rows=collected;dataLoaded=true;
    for(const r of rows){r.businessDate=new Date(r.createdAt).toLocaleDateString('sv-SE',{timeZone:'Asia/Tokyo',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit'});r.cost=Number(r.data?.custom_单个采购价)||null;r.suggestion=price(r,'custom_目标毛利率达标售价');r.profit=price(r,'custom_运营后毛利润');r.margin=price(r,'custom_运营后毛利率');r.operationRate=['custom_aione_coupon','custom_aione_points','custom_aione_ads','custom_aione_other'].reduce((n,k)=>n+Number(r.data?.[k]||0),0);const costs=['custom_到日本仓成本','custom_日本配送日本','custom_平台交易成本','custom_销售运营成本'].map(k=>price(r,k));r.totalCost=costs.every(n=>n!=null)?costs.reduce((a,b)=>Number(a)+Number(b),0):null;}
    for(const [key,value,label] of [['platform',r=>r.source?.platform,r=>r.source?.platform],['category',r=>r.data?.item_group,r=>r.data?.item_group],['owner',r=>r.owner,r=>r.ownerName||r.owner],['selector',r=>r.selector,r=>r.selectorName||r.selector]])workspace.setFilterOptions(key,[...new Map(rows.filter(r=>value(r)).map(r=>[value(r),{value:value(r),label:label(r)}])).values()],workspace.getState().filters[key]);
    workspace.setFilterOptions('stage',[...new Map(rows.map(r=>[r.stage.code,{value:r.stage.code,label:r.stage.label}])).values()],workspace.getState().filters.stage);
    workspace.setItems(rows);drawTabs();status.textContent='';
  }
  async function act(action,records,extra={}){
    if(busy)return false;busy=true;status.textContent='正在保存…';
    try{
      if(['return','archive','abandon'].includes(action)&&!confirm(`确认对 ${records.length} 条选品执行此操作？历史资料和贡献将保留。`))return false;
      let reason;if(action==='abandon'){reason=prompt('简短记录不继续开发的原因');if(!reason?.trim())return false;}
      await api('/action','POST',{action,ids:records.map(r=>r.id),versions:Object.fromEntries(records.map(r=>[r.id,r.version])),...extra,...(reason?{reason}:{})});
      status.textContent='已保存，工作之家同步关联同一业务任务。';announceWorkItemsChanged({reason:'selection-assignment'});await load();return true;
    }catch(error){status.textContent=error.message;throw error;}finally{busy=false;}
  }
  function assign(records,anchor){return openMemberAssignment({anchor,people:boot.people,records,personId:me,onAssign:async(owner,confirmation)=>{const ok=await act('assign',records,{owner,...confirmation});if(!ok)throw Error('操作尚未完成，请重试');}});}
  function importTemplate(){
    const input=document.createElement('input');input.type='file';input.accept='.xlsx,.csv';
    input.onchange=async()=>{try{const file=input.files[0];if(!file)return;if(file.size>2000000)throw Error('导入文件超过2MB');const bytes=new Uint8Array(await file.arrayBuffer());let binary='';for(const b of bytes)binary+=String.fromCharCode(b);const payload={filename:file.name,base64:btoa(binary)};
      const preview=await workspaceApi('/api/v1/selection-workspace/import',{method:'POST',body:JSON.stringify(payload)});
      if(preview.errors?.length)throw Error(preview.errors.map(e=>'第'+e.line+'行：'+e.error).join('；'));
      if(!confirm('校验通过，共'+preview.items.length+'条。确认导入为新草稿？'))return;
      await workspaceApi('/api/v1/selection-workspace/import',{method:'POST',body:JSON.stringify({...payload,commit:true})});await load();
    }catch(e){status.textContent=e.message;}};input.click();
  }
  async function exportDetails(format){
    if(!filteredRows.length){status.textContent='当前筛选没有可导出记录';return;}
    const q=new URLSearchParams({format,ids:filteredRows.map(r=>r.id).join(','),...(scope==='mine'?{owner:me}:{}),archived:String(workspace.getState().filters.archive==='archived')});
    try{await (options.download||aioneDownload)('/api/v1/selection-workspace/export?'+q,{fileName:'选品录入资料.'+format});}catch(e){status.textContent=e.message;}
  }
  async function exportRecords(){
    if(!filteredRows.length){status.textContent='当前筛选没有可导出记录';return;}
    try{await (options.download||aioneDownload)(base+'/export?scope='+scope+'&ids='+encodeURIComponent(filteredRows.map(r=>r.id).join(',')),{fileName:'选品与录入.xlsx'});}catch(e){status.textContent=e.message;}
  }
  host.addEventListener('click',async event=>{
    const button=event.target.closest('[data-object-action]');if(!button)return;
    const row=rows.find(r=>r.id===button.closest('[data-object-id]')?.dataset.objectId);if(!row)return;
    const action=button.dataset.objectAction;
    try{if(action==='open')location.hash=route(row);else if(action==='assign')await assign([row],button);else if(['restore','archive'].includes(action))await batchAction(action,[row]);else await act(action,[row]);}catch(e){status.textContent=e.message;}
  },{signal});
  drawTabs();drawStages();
  async function reload(){try{await load();}catch(e){if(!disposed){workspace.showError('选品读取失败',e.message);retryError(e,reload);}}}
  await reload();
}
