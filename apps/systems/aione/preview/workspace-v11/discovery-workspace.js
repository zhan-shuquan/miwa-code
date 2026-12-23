import {objectActionHtml} from '../../js/components/object-action-controls.js';
import {pinBusinessWorkspaceHeader} from '../../js/components/business-workspace-header.js';
import {showActionToast} from '../../js/components/action-toast.js';
import {renderContributionBenefits} from '../../js/data/contribution-benefits.js';
import {enhancePageHeader} from '../../js/components/page-header.js';
import {createObjectWorkspace} from '../../js/components/universal-workspace.js';
import {openPageHelp} from '../../js/components/page-help.js';
import {discoveryHelp} from './discovery-help.js';
import {channels} from './channels.js';
import {downloadCsv} from '../../js/components/delimited-text.js';
import {discoveryExportRows} from './discovery-transfer.js';
import {loadSelectionRuntime} from '../../js/services/selection-runtime.js';
import {aioneApi} from '../../js/services/aione-api-client.js';
import {mountRelatedObject} from '../../js/components/object-presenter.js';
import {renderFlow} from '../../js/components/flow-component.js';
import {openWorkbookIntake} from '../../js/components/workbook-intake-dialog.js';
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const date=v=>new Date(v).toLocaleString('zh-CN',{timeZone:'Asia/Tokyo',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hour12:false});
export function mountDiscoveryWorkspace({root,host,me,modal,command,reload,fetchRecords,fetchDeleted,fetchDetail}){
  let rows=[],state='mine',lastSnapshot='';const lifetime=new AbortController();const importErrors=new Map();
  const related=new Map();
  async function relatedSelection(r){
    if(!r.libraryCompletion||!r.selectionId||!r.selectionNo||me.role==='external')return null;
    const key=r.selectionId+':'+r.selectionNo;
    if(!related.has(key))related.set(key,(async()=>{
      try{const runtime=await loadSelectionRuntime(p=>aioneApi(p,{}, {baseUrl:''}));
        const value=await aioneApi(runtime.apiBase+'/pool/records/'+encodeURIComponent(r.selectionId),{}, {baseUrl:''});
        return value.id===r.selectionId&&value.selectionNo===r.selectionNo?value:null;
      }catch{return null;}
    })());
    return related.get(key);
  }
  root.querySelectorAll('[data-scope]').forEach(el=>el.closest('nav')?.remove());
  const heading=root.querySelector('[data-page-primary-header]');
  heading.classList.add('miwa-page-help-heading');
  const primary=heading.querySelector('h1').parentElement;primary.classList.add('miwa-page-heading__primary');
  const add=heading.querySelector('[data-add]');add.textContent='＋ 添加';primary.append(add);
  heading.querySelector('.miwa-page-heading__help')?.remove();
  const help=document.createElement('div');help.className='miwa-page-heading__help';heading.append(help);
  for(const [kind,label] of [['guide','操作指南'],['videos','视频教程'],['benefits','积分与收益']]){
    heading.querySelector('[data-help="'+kind+'"]')?.remove();const b=document.createElement('button');b.dataset.help=kind;b.textContent=label;b.onclick=()=>{if(kind==='benefits'){const d=modal('积分与收益');renderContributionBenefits(d.querySelector('[data-dialog-body]'));}else openPageHelp({modal,content:discoveryHelp,kind});};help.append(b);
  }
  enhancePageHeader(heading,{helpActions:[{button:help.querySelector('[data-help=guide]'),icon:'knowledge'},{button:help.querySelector('[data-help=videos]'),icon:'playCircle'},{button:help.querySelector('[data-help=benefits]'),icon:'wallet'}]});
  host.replaceChildren();
  const flow=document.createElement('div');flow.setAttribute('aria-label','整体业务路线，前五步员工操作，最后一步系统自动处理');host.append(flow);
  renderFlow(flow,['发现商品','认领筛选','1688找同款','加入1688选品库','提交商品表格','导入选品池'].map((label,i)=>({label,actor:i===5?'系统自动':'员工操作',description:['寻找商品机会','判断开发潜力','匹配采购货源','收藏目标商品','下载并提交资料','完成初次筛选'][i]})),{route:true});
  const folder=document.createElement('p');folder.className='miwa-discovery-submission';
  const folderUrl=me.submissionFolder?.url;
  if(typeof folderUrl==='string'&&/^https:\/\/drive\.google\.com\/drive\/folders\/[\w-]+$/.test(folderUrl))folder.innerHTML=`<a href="${esc(folderUrl)}" target="_blank" rel="noopener noreferrer">📁 我的资料提交文件夹 · ${esc(me.personId)} ↗</a>`;
  else folder.textContent='我的资料提交文件夹尚未配置，请使用导入提交商品表格。';
  host.append(folder);
  const stateBar=document.createElement('nav');stateBar.className='miwa-workspace-tabs miwa-workspace-tabs--underline';stateBar.setAttribute('aria-label','业务状态');
  const status=document.createElement('p');status.setAttribute('role','status');status.hidden=true;host.append(stateBar,status);
  const matches=(r,key)=>!r.archivedAt&&(key==='all'||(key==='mine'?mine(r):key==='available'?canClaim(r):!!r.libraryCompletion));
  const searchText=r=>[r.discoveryNo,r.selectionNo,r.title,...r.sources.map(s=>s.url),r.discovererName].join(' ');
  const matchesFilters=(r,s)=>(me.role!=='external'||r.discoverer===me.personId)&&(!s.filters.channel||r.sources[0]?.channelId===s.filters.channel)&&(!s.filters.workflow||stage(r)===s.filters.workflow)&&searchText(r).toLowerCase().includes(s.query.toLowerCase());
  const internal=me.role!=='external';
  const pending=r=>!r.archivedAt&&!r.libraryCompletion&&!r.selectionId;
  const mine=r=>internal&&pending(r)&&r.owner===me.personId;
  const canClaim=r=>internal&&pending(r)&&!r.owner;
  const canDelete=mine;
  const purchase=r=>r.purchaseSource?.url||(r.sources||[]).find(s=>s.channelId==='1688')?.url||'';
  const stage=r=>r.libraryCompletion?'completed':importErrors.has(r.id)?'error':!r.owner?'available':purchase(r)?'materials':'source';
  const progress=r=>({completed:'已进入选品池',error:'本次导入失败',available:'待认领',materials:'待提交资料',source:'待筛选 · 找1688同款'})[stage(r)];
  const canArchive=r=>internal&&r.owner===me.personId&&!r.archivedAt;
  const selectionHref=r=>'/#/product-home?view=entry&id='+encodeURIComponent(r.selectionId);
  const deletion={key:'delete',label:'删除',visible:canDelete};
  const fields=[
    {label:'发现渠道',value:r=>channels.find(c=>c.id===r.sources[0]?.channelId)?.name||'其他来源',link:r=>r.sources[0]?.url},
    {label:'发现人',value:r=>r.discovererName||r.discoverer},

    {label:'认领人',visible:r=>!!r.owner,value:r=>r.ownerName||r.owner},

    {label:'1688商品链接',visible:r=>!!r.owner||!!purchase(r),value:purchase,renderHtml:r=>purchase(r)?`<a href="${esc(purchase(r))}" target="_blank" rel="noopener noreferrer">${r.sources[0]?.channelId==='1688'?'原始1688商品':'已关联1688同款'} ↗</a>`:mine(r)?'<span class="miwa-object-field-editor"><input data-purchase-url type="url" aria-label="1688同款商品链接" placeholder="粘贴1688同款链接"><button data-object-action="candidate">提交1688同款</button></span>':'等待认领人粘贴同款链接'},
    {label:'关联选品编号',visible:r=>!!r.selectionNo,value:r=>r.selectionNo,renderHtml:r=>`<span data-related-selection>${esc(r.selectionNo)}</span>`},

    {label:'业务结果',wrap:true,value:progress},

  ];
  const actions=[{key:'claim',label:'认领',primary:true,visible:canClaim},{key:'import',label:r=>importErrors.has(r.id)?'重新导入':'导入商品资料',primary:true,visible:r=>mine(r)&&!!purchase(r)},{key:'help',label:'操作流程'},{key:'more',items:[{key:'detail',label:'业务详情与历史'},{key:'unclaim',label:'取消认领',visible:mine},{key:'archive',label:'归档',visible:canArchive},deletion]},{key:'claimed',label:'已被认领',icon:'lock',disabled:true,visible:r=>internal&&pending(r)&&!!r.owner&&r.owner!==me.personId}];
  const workspace=createObjectWorkspace(host,{
    pageId:'discovery-final:'+me.personId,views:['card','list'],toolbarMode:'adaptive',primaryFilterKey:'workflow',compactSearch:true,moreActions:internal?[{key:'archives',label:'归档记录',onClick:()=>openManaged('archive')},{key:'trash',label:'回收站',onClick:()=>openManaged('trash')}]:[],allowImport:internal,allowExport:!!fetchRecords,
    onImportRequest:()=>openWorkbookIntake({modal,onApplied:reload}),
    sortOptions:[{value:'created-desc',label:'发现时间：新到旧',field:'createdAt',type:'date',direction:'desc'},{value:'created-asc',label:'发现时间：旧到新',field:'createdAt',type:'date',direction:'asc'},{value:'claimed-desc',label:'认领时间：新到旧',field:'claimedAt',type:'date',direction:'desc'}],
    onExportRequest:async filters=>{
      const tab=state;status.hidden=false;status.textContent='正在核对导出范围…';
      try{const authorized=await fetchRecords(),selected=authorized.filter(r=>matches(r,tab)&&matchesFilters(r,filters));
        if(!selected.length){status.textContent='当前筛选范围没有可导出商品';return;}
        downloadCsv('商品发现-'+new Date().toISOString().slice(0,10)+'.csv',discoveryExportRows(selected,{external:me.role==='external'}));
        status.textContent='已导出当前筛选范围 '+selected.length+' 条商品发现';
      }catch(e){status.textContent=e.message;}
    },
    filters:[{key:'workflow',label:'业务流程',allLabel:'全部业务流程',options:[{value:'available',label:'待认领'},{value:'source',label:'待找同款'},{value:'materials',label:'待提交资料'},{value:'error',label:'本次导入失败'},{value:'completed',label:'已完成'}]},{key:'channel',label:'发现渠道',allLabel:'全部渠道',options:channels.map(c=>({value:c.id,label:c.name}))}],
    filterItem:(r,s)=>matches(r,state)&&matchesFilters(r,s),
    onVisibleItems:()=>drawTabs(),
    batch:!internal?null:{canSelect:r=>canClaim(r)||mine(r)||canArchive(r),canConfirm:canClaim,label:'认领',onConfirm:records=>act(records,'claim'),secondaryActions:[{key:'archive',label:'归档',canConfirm:canArchive,onConfirm:records=>act(records,'archive')},{key:'unclaim',label:'取消认领',canConfirm:mine,onConfirm:records=>act(records,'unclaim')},{key:'delete',label:'删除',canConfirm:mine,onConfirm:records=>remove(records,true)}]},
    searchText,searchPlaceholder:'搜索商品机会',
    card:{variant:'rich-media',density:'compact',naturalHeight:true,adaptiveFields:true,media:false,hideState:true,headerActions:[],title:r=>r.title||r.discoveryNo||'商品发现',sourceHref:r=>r.sources[0]?.url,
      type:()=>'',
      state:progress,metaFields:[{label:'发现编号',visible:r=>!!r.title,value:r=>r.discoveryNo},...fields],actions},
    list:{density:'compact',fields:[{label:'发现编号',width:140,value:r=>r.discoveryNo},...fields.map(f=>({...f,width:150})),{label:'操作',width:190,className:'miwa-table-actions',actions}],actions:[]},
    mountActions:({item:r,host:footer})=>{
      const card=footer.closest('[data-object-id]');
      for(const button of card.querySelectorAll('[data-object-action]'))button.onclick=async()=>{
        button.disabled=true;
        try{const action=button.dataset.objectAction;if(action==='import'){openWorkbookIntake({modal,discovery:r,onFailure:e=>{importErrors.set(r.id,e.message);workspace.setItems(rows);},onApplied:async()=>{importErrors.delete(r.id);await reload();}});return;}if(action==='detail'||action==='help'){await openInfo(r,action);return;}if(action==='delete')await remove([r]);else await act([r],action,action==='candidate'?{url:card.querySelector('[data-purchase-url]').value.trim()}:{});}
        catch(e){status.hidden=false;status.textContent=e.message;button.disabled=false;}
        finally{if(button.isConnected)button.disabled=false;}
      };
      if(r.libraryCompletion)card.classList.add('is-complete');
      void relatedSelection(r).then(value=>{
        if(!value||!card.isConnected)return;
        const helpAction=card.querySelector('[data-object-action=help]');
        if(helpAction&&!card.querySelector('[data-object-action=selection]'))helpAction.insertAdjacentHTML('beforebegin',objectActionHtml({key:'selection',label:'进入选品记录',href:selectionHref},r));
        mountRelatedObject(card,{id:value.id,label:value.selectionNo,imageUrl:value.sourceFacts?.image,href:'/#/product-home?view=entry&id='+encodeURIComponent(value.id)});
      });
    },
  });
  pinBusinessWorkspaceHeader(host,{nodes:[heading,flow,folder,stateBar],collapsible:[flow,folder],signal:lifetime.signal});
  async function openInfo(r,kind){
    const d=modal(kind==='help'?'当前操作流程':'业务详情与历史'),body=d.querySelector('[data-dialog-body]');
    const p=document.createElement('p');p.textContent=kind==='help'?(!r.owner?'先认领并判断经营潜力。':!purchase(r)?'找到1688同款后粘贴链接并保存；无价值可删除。':r.libraryCompletion?'资料已进入选品池，点击进入选品记录继续工作。':'加入1688选品库、导出原始表格，然后点击导入商品资料。手动导入无需等待Drive扫描；成功后不用重复提交。'):'正在读取…';body.append(p);
    if(importErrors.has(r.id)){const error=document.createElement('p');error.textContent=importErrors.get(r.id);body.append(error);}
    if(kind==='detail'){try{const item=await fetchDetail(r.id);p.textContent=(item.title||'商品发现')+' · '+item.discoveryNo;
      for(const [label,value] of [['发现时间',item.createdAt],['认领时间',item.claimedAt],['同款保存时间',item.sourcedAt],['入池时间',item.pooledAt]]){if(value){const line=document.createElement('p');line.textContent=label+'：'+date(value);body.append(line);}}
      for(const event of item.events||[]){const line=document.createElement('p');line.textContent=date(event.created_at)+' · '+(event.payload?.actorName||event.actor_person_id||'系统')+' · '+event.event_type;body.append(line);}
    }catch(e){p.textContent=e.message;}}
  }
  async function openManaged(kind){
    const d=modal(kind==='trash'?'回收站':'归档记录'),body=d.querySelector('[data-dialog-body]');body.textContent='正在读取…';
    try{const records=kind==='trash'?await fetchDeleted():(await fetchRecords()).filter(r=>r.archivedAt);body.replaceChildren();
      if(!records.length)body.textContent='暂无记录';
      for(const r of records){const line=document.createElement('p'),label=document.createElement('span');label.textContent=(r.discoveryNo||'')+' · '+(r.title||'商品机会')+' ';line.append(label);
        if(kind==='trash'?r.canRestore:r.owner===me.personId){const button=document.createElement('button');button.dataset.managedRecord=r.id;button.textContent=kind==='trash'?'恢复':'取消归档';button.onclick=async()=>{button.disabled=true;try{await command(r.id,{action:kind==='trash'?'restore':'unarchive'});line.remove();await reload();}catch(e){label.textContent=e.message;button.disabled=false;}};line.append(button);}body.append(line);}
    }catch(e){body.textContent=e.message;}
  }
  async function remove(records){
    if(records.some(r=>!canDelete(r)))throw Error('仅可删除本人认领、尚未进入选品池的记录');

    const deleted=[];try{for(const r of records){await command(r.id,{action:'delete'});deleted.push(r.id);}}finally{await reload();if(deleted.length)showActionToast({message:'已删除',onAction:async()=>{for(const id of deleted)await command(id,{action:'restore'});await reload();}});}
    return true;
  }
  async function act(records,action,detail={}){
    status.hidden=false;status.textContent='正在保存…';const errors=[];let saved=0;
    for(const r of records){try{await command(r.id,{action,...detail});saved++;}catch(e){errors.push((r.discoveryNo||r.id)+'：'+e.message);}}
    await reload();status.textContent='已处理 '+saved+' 条'+(errors.length?'；'+errors.join('；'):'');return !errors.length;
  }
  function drawTabs(){
    stateBar.replaceChildren();const scoped=rows.filter(r=>matchesFilters(r,workspace.getState()));
    for(const [key,text] of [['mine','我的认领'],['available','待认领'],['completed','已完成'],['all','全部']]){
      const b=document.createElement('button');b.dataset.discoveryState=key;b.textContent=text+' · '+scoped.filter(r=>matches(r,key)).length;b.setAttribute('aria-pressed',String(state===key));b.onclick=()=>{workspace.batch?.cancel();state=key;workspace.setItems(rows);};stateBar.append(b);
    }
  }
  return {dispose(){lifetime.abort();host.before(heading);},setItems(next){
    const snapshot=JSON.stringify(next);if(snapshot===lastSnapshot)return;lastSnapshot=snapshot;
    const openMenus=new Set([...host.querySelectorAll("[data-object-id] details[open]")].map(el=>el.closest("[data-object-id]")?.dataset.objectId));
    const drafts=[...host.querySelectorAll("[data-purchase-url]")].map(el=>({id:el.closest("[data-object-id]")?.dataset.objectId,value:el.value,focused:el===document.activeElement}));
    rows=[...next].sort((a,b)=>b.createdAt.localeCompare(a.createdAt));
    workspace.setItems(rows);
    for(const el of host.querySelectorAll("[data-object-id] details"))if(openMenus.has(el.closest("[data-object-id]")?.dataset.objectId))el.open=true;
    for(const el of host.querySelectorAll("[data-purchase-url]")){const draft=drafts.find(d=>d.id===el.closest("[data-object-id]")?.dataset.objectId);if(draft){el.value=draft.value;if(draft.focused)el.focus({preventScroll:true});}}
  }};
}
