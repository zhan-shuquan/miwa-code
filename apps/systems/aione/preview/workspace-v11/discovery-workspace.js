import {objectActionHtml,mountObjectInteractionHints} from '../../js/components/object-action-controls.js';
import {pinBusinessWorkspaceHeader} from '../../js/components/business-workspace-header.js';
import {showActionToast} from '../../js/components/action-toast.js';
import {renderContributionBenefits} from '../../js/data/contribution-benefits.js';
import {enhancePageHeader} from '../../js/components/page-header.js';
import {createObjectWorkspace} from '../../js/components/universal-workspace.js';
import {openPageHelp} from '../../js/components/page-help.js';
import {discoveryHelp} from './discovery-help.js';
import {channels,identifyChannel} from './channels.js';
import {downloadCsv} from '../../js/components/delimited-text.js';
import {discoveryExportRows} from './discovery-transfer.js';
import {loadSelectionRuntime} from '../../js/services/selection-runtime.js';
import {aioneApi} from '../../js/services/aione-api-client.js';
import {mountRelatedObject,objectSourceLinksHtml} from '../../js/components/object-presenter.js';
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
  host.replaceChildren();host.classList.add('miwa-action-workspace');
  const flow=document.createElement('div');flow.setAttribute('aria-label','整体业务路线，前五步员工操作，最后一步系统自动处理');host.append(flow);
  const flowSteps=[
    {key:'discover',label:'发现商品',icon:'search',description:'员工操作：寻找商品机会，通过添加、手机分享或插件提交。'},
    {key:'available',label:'认领筛选',icon:'taskCheck',clickable:true,description:'员工操作：查看当前范围内待认领的商品。'},
    {key:'source',label:'1688找同款',icon:'link',clickable:true,description:'员工操作：查看已认领但尚未关联1688同款的商品。'},
    {key:'library',label:'加入1688选品库',icon:'folderAdd',description:'员工操作：在1688收藏商品。本系统不猜测是否已经收藏，没有独立完成状态。'},
    {key:'materials',label:'提交商品表格',icon:'table',clickable:true,description:'员工操作：查看已有1688链接、等待提交资料的商品。'},
    {key:'completed',label:'导入选品池',icon:'database',clickable:true,description:'系统自动：资料准确入池并关联成功的商品。'}
  ];
  const folder=document.createElement('p');folder.className='miwa-discovery-submission';
  const folderUrl=me.submissionFolder?.url;
  if(typeof folderUrl==='string'&&/^https:\/\/drive\.google\.com\/drive\/folders\/[\w-]+$/.test(folderUrl))folder.innerHTML=`<a href="${esc(folderUrl)}" target="_blank" rel="noopener noreferrer">📁 我的资料提交文件夹 · ${esc(me.personId)} ↗</a>`;
  else folder.textContent='我的资料提交文件夹尚未配置，请使用导入提交商品表格。';
  folder.hidden=window.AIONE_DISCOVERY_DRIVE_SCAN_ENABLED!==true;host.append(folder);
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
  const sourceLinks=r=>{
    const source=r.sources?.[0],channel=source&&(channels.find(c=>c.id===source.channelId)||channels.find(c=>c.id===identifyChannel(source.url)));
    let label=channel?.name;try{label||=new URL(source?.url).hostname;}catch{label='来源未记录';}
    const links=source?.url?[{href:source.url,label,role:'original',hint:'打开原始发现商品：'+label}]:[];
    if(channel?.id!=='1688'&&purchase(r)&&purchase(r)!==source?.url)links.push({href:purchase(r),label:'1688',role:'purchase',hint:'打开已关联的1688采购商品'});
    return links;
  };
  const stage=r=>r.libraryCompletion?'completed':importErrors.has(r.id)?'error':!r.owner?'available':purchase(r)?'materials':'source';
  const progress=r=>({completed:'已进入选品池',error:'本次导入失败',available:'待认领',materials:'待提交资料',source:'待筛选 · 找1688同款'})[stage(r)];
  const canArchive=r=>internal&&r.owner===me.personId&&!r.archivedAt;
  const selectionHref=r=>'/#/product-home?view=entry&id='+encodeURIComponent(r.selectionId);
  const deletion={key:'delete',label:'删除',danger:true,visible:canDelete};
  const guidance=r=>!r.owner?'先认领并判断经营潜力；没有价值的商品可按权限删除。':!purchase(r)?'打开原商品寻找1688同款，然后提交一次同款链接。':r.libraryCompletion?'资料已成功进入选品池，进入选品录入继续工作。':'在1688加入选品库并导出商品表格，直接导入；自动扫描当前暂停，不必等待或重复提交。';
  const coreActions=[
    {key:'claim',label:'认领商品',primary:true,visible:canClaim},
    {key:'candidate',label:'提交1688同款',primary:true,visible:r=>mine(r)&&!purchase(r)},
    {key:'import',label:r=>importErrors.has(r.id)?'重新导入':'导入商品资料',primary:true,visible:r=>mine(r)&&!!purchase(r)},
    {key:'claimed',label:'已被认领',icon:'lock',disabled:true,visible:r=>internal&&pending(r)&&!!r.owner&&r.owner!==me.personId}
  ];
  const menu={key:'more',groups:[{key:'record',label:'记录',items:[{key:'detail',label:'业务详情与历史'}]},{key:'manage',label:'管理',items:[{key:'unclaim',label:'取消认领',visible:mine},{key:'archive',label:'归档',visible:canArchive},deletion]}]};
  const primaryHtml=r=>coreActions.map(a=>objectActionHtml(a,r)).join('')+(r.libraryCompletion?'<span data-related-primary></span>':'');
  const workspace=createObjectWorkspace(host,{
    pageId:'discovery-final:'+me.personId,views:['card','list'],toolbarMode:'adaptive',responsiveToolbar:true,toolbarActions:{import:{permitted:internal},export:{permitted:!!fetchRecords}},compactSearch:true,moreActions:internal?[{key:'archives',label:'归档记录',onClick:()=>openManaged('archive')},{key:'trash',label:'回收站',onClick:()=>openManaged('trash')},{key:'import-errors',label:'本次导入异常',onClick:()=>workspace.setFilter('error','workflow')}]:[],allowImport:internal,allowExport:!!fetchRecords,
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
    filters:[{key:'workflow',type:'hidden',label:'业务阶段'},{key:'channel',label:'发现渠道',allLabel:'全部渠道',options:channels.map(c=>({value:c.id,label:c.name}))}],
    filterItem:(r,s)=>matches(r,state)&&matchesFilters(r,s),
    onVisibleItems:()=>{drawTabs();drawFlow();},
    batch:!internal?null:{canSelect:r=>canClaim(r)||mine(r)||canArchive(r),canConfirm:canClaim,label:'认领',onConfirm:records=>act(records,'claim'),secondaryActions:[{key:'archive',label:'归档',canConfirm:canArchive,onConfirm:records=>act(records,'archive')},{key:'unclaim',label:'取消认领',canConfirm:mine,onConfirm:records=>act(records,'unclaim')},{key:'delete',label:'删除',canConfirm:mine,onConfirm:records=>remove(records,true)}]},
    searchText,searchPlaceholder:'搜索商品机会',
    card:{variant:'action',title:r=>r.discoveryNo,sourceLinks,state:progress,headerActions:[menu],actions:coreActions,awaitRelated:r=>!!r.libraryCompletion,guidance,error:r=>importErrors.get(r.id)},
    list:{density:'compact',fields:[
      {label:'商品',width:220,renderHtml:r=>`<strong>${esc(r.discoveryNo)}</strong>${r.title?`<p>${esc(r.title)}</p>`:''} ${objectSourceLinksHtml(sourceLinks(r))}`},
      {label:'当前状态',width:150,renderHtml:r=>esc(progress(r))+(importErrors.has(r.id)?`<p class="miwa-action-error" role="alert">${esc(importErrors.get(r.id))}</p>`:'')},
      {label:'核心操作',width:180,renderHtml:primaryHtml},
      {label:'更多',width:65,actions:[menu]}
    ],actions:[]},
    mountActions:({item:r,host:footer})=>{
      const card=footer.closest('[data-object-id]');card.dataset.owner=r.owner||'';card.dataset.claimedAt=r.claimedAt||'';
      for(const button of card.querySelectorAll('[data-object-action]'))button.onclick=async()=>{
        button.disabled=true;
        try{const action=button.dataset.objectAction;if(action==='import'){openWorkbookIntake({modal,discovery:r,onFailure:e=>{importErrors.set(r.id,e.message);workspace.setItems(rows);},onApplied:async()=>{importErrors.delete(r.id);await reload();}});return;}if(action==='candidate'){openCandidate(r);return;}if(action==='detail'){await openInfo(r);return;}if(action==='delete')await remove([r]);else await act([r],action);}
        catch(e){status.hidden=false;status.textContent=e.message;button.disabled=false;}
        finally{if(button.isConnected)button.disabled=false;}
      };
      if(r.libraryCompletion)card.classList.add('is-complete');
      if(r.libraryCompletion)void relatedSelection(r).then(value=>{
        if(!card.isConnected)return;
        const slot=card.querySelector('[data-related-primary]');
        if(!value){if(slot)slot.textContent='关联选品暂不可访问';return;}
        if(slot)slot.innerHTML=objectActionHtml({key:'selection',label:'进入选品录入',primary:true,exposeActionKey:true,href:selectionHref},r);
        mountRelatedObject(card,{id:value.id,label:value.selectionNo,imageUrl:value.sourceFacts?.image,href:'/#/product-home?view=entry&id='+encodeURIComponent(value.id)});
      });
    },
  });
  pinBusinessWorkspaceHeader(host,{nodes:[heading,flow,folder,stateBar],collapsible:folder.hidden?[flow]:[flow,folder],expandLabel:folder.hidden?'展开业务流程':'展开业务流程与资料文件夹',signal:lifetime.signal});
  mountObjectInteractionHints(root,{signal:lifetime.signal});
  const compactDialog=title=>{const d=modal(title);d.classList.add('miwa-dialog-compact');return d;};
  function drawFlow(){const active=workspace.getState().filters.workflow;renderFlow(flow,flowSteps,{navigation:true,activeKey:active,onSelect:key=>workspace.setFilter(key===active?'':key,'workflow')});}
  function openCandidate(r){
    const d=compactDialog('提交1688同款'),body=d.querySelector('[data-dialog-body]');
    body.innerHTML=`<form><label>1688商品链接<input data-purchase-url type="url" required placeholder="粘贴1688同款链接"></label><p role="status"></p><button type="submit" class="miwa-object-primary">提交1688同款</button></form>`;
    const form=body.querySelector('form'),button=form.querySelector('button');form.onsubmit=async e=>{e.preventDefault();button.disabled=true;try{await command(r.id,{action:'candidate',url:form.querySelector('input').value.trim()});await reload();d.close();}catch(error){form.querySelector('[role=status]').textContent=error.message;button.disabled=false;}};form.querySelector('input').focus();
  }
  async function openInfo(r){
    const d=compactDialog('业务详情与历史'),body=d.querySelector('[data-dialog-body]');body.textContent='正在读取…';
    try{const item=await fetchDetail(r.id);body.replaceChildren();
      const labels={'source.submitted':'发现商品','discovery.claim':'认领商品','discovery.unclaim':'取消认领','discovery.candidate':'关联1688同款','discovery.archive':'归档商品','discovery.unarchive':'取消归档','discovery.delete':'删除商品','discovery.restore':'恢复商品','discovery.intake-completed':'资料入池并完成关联','discovery.intake':'商品资料接收','discovery.completed':'进入选品池','discovery.complete':'进入选品池','discovery.selection_linked':'关联选品记录'};
      const facts=[['发现编号',item.discoveryNo],['商品名称',item.title],['原始来源',item.sources?.[0]?.url],['发现人',item.discovererName||item.discoverer],['发现时间',item.createdAt&&date(item.createdAt)],['认领人',item.ownerName||item.owner],['认领时间',item.claimedAt&&date(item.claimedAt)],['1688同款',purchase(item)],['同款保存时间',item.sourcedAt&&date(item.sourcedAt)],['完成时间',(item.libraryCompletion?.at||item.pooledAt)&&date(item.libraryCompletion?.at||item.pooledAt)],['关联选品',item.selectionNo],['当前状态',progress(item)]];
      const dl=document.createElement('dl');dl.className='miwa-object-detail-facts';for(const [label,value] of facts){if(!value)continue;const dt=document.createElement('dt'),dd=document.createElement('dd');dt.textContent=label;dd.textContent=value;dl.append(dt,dd);}body.append(dl);
      const title=document.createElement('h3');title.textContent='业务历史';body.append(title);
      for(const event of item.events||[]){const line=document.createElement('p');line.textContent=date(event.created_at)+' · '+(event.payload?.actorName||event.actor_person_id||'系统')+' · '+(labels[event.event_type]||'业务记录更新');body.append(line);}
    }catch(e){body.textContent=e.message;}
  }
  async function openManaged(kind){
    const d=modal(kind==='trash'?'回收站':'归档记录');d.classList.add('miwa-dialog-managed');const body=d.querySelector('[data-dialog-body]');body.textContent='正在读取…';
    try{let records=kind==='trash'?await fetchDeleted():(await fetchRecords()).filter(r=>r.archivedAt);body.replaceChildren();
      const note=document.createElement('p');note.textContent='仅处理勾选记录；全选仅限当前页符合权限的记录。保留原编号与历史，不操作下游业务。';body.append(note);
      const feedback=document.createElement('p');feedback.setAttribute('role','status');body.append(feedback);
      const allowed=r=>kind==='trash'?r.canRestore:r.owner===me.personId,label=kind==='trash'?'恢复':'取消归档';
      const apply=async items=>{const done=[],errors=[];for(const r of items){try{await command(r.id,{action:kind==='trash'?'restore':'unarchive'});done.push(r.id);}catch(e){errors.push((r.discoveryNo||r.id)+'：'+e.message);}}records=records.filter(r=>!done.includes(r.id));view.setItems(records);await reload();feedback.textContent='已'+label+' '+done.length+' 条'+(errors.length?'；'+errors.join('；'):'');return !errors.length;};
      const view=createObjectWorkspace(body,{pageId:'discovery-managed:'+kind+':'+me.personId,views:['list'],pagination:true,pageSize:20,allowImport:false,allowExport:false,
        filters:[{key:'eligible',label:'操作范围',allLabel:'全部记录',options:[{value:'mine',label:'本人可'+label}]}],filterItem:(r,s)=>!s.filters.eligible||allowed(r),searchText:r=>[r.discoveryNo,r.title,r.deletedBy].join(' '),searchPlaceholder:'搜索编号或名称',
        batch:{canSelect:allowed,label:'批量'+label,onConfirm:apply},
        list:{fields:[{label:'发现编号',value:r=>r.discoveryNo},{label:'商品',value:r=>r.title||'未记录名称'},{label:kind==='trash'?'删除时间':'归档时间',value:r=>date(r.deletedAt||r.archivedAt)},{label:'操作人员',value:r=>r.deletedBy||r.archivedBy||'未记录'},{label:'操作',actions:[{key:'recover',label,visible:allowed}]}]},
        mountActions:({item,host:target})=>{const b=target.closest('tr')?.querySelector('[data-object-action=recover]');if(b){b.dataset.managedRecord=item.id;b.onclick=async()=>{b.disabled=true;await apply([item]);};}}
      });view.setItems(records);
    }catch(e){body.textContent=e.message;}
  }
  async function remove(records){
    if(records.some(r=>!canDelete(r)))throw Error('仅可删除本人认领、尚未进入选品池的记录');
    const deleted=[],errors=[];for(const r of records){try{await command(r.id,{action:'delete'});deleted.push(r.id);}catch(e){errors.push((r.discoveryNo||r.id)+'：'+e.message);}}
    await reload();status.hidden=false;status.textContent='已删除 '+deleted.length+' 条'+(errors.length?'；'+errors.join('；'):'');
    if(deleted.length)showActionToast({message:'已移入回收站 '+deleted.length+' 条',onAction:async()=>{const failures=[];let count=0;for(const id of deleted){try{await command(id,{action:'restore'});count++;}catch(e){failures.push(e.message);}}await reload();status.textContent='已恢复 '+count+' 条'+(failures.length?'；'+failures.join('；'):'');}});
    return !errors.length;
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
  return {openRecords(ids){
    if(ids.length===1)return openInfo({id:ids[0]});
    const d=compactDialog('已有商品记录'),body=d.querySelector('[data-dialog-body]');
    for(const id of ids){const r=rows.find(r=>r.id===id),button=document.createElement('button');button.textContent=r?[r.discoveryNo,r.title].filter(Boolean).join(' · '):'查看已有记录';button.onclick=()=>{d.close();void openInfo({id});};const line=document.createElement('p');line.append(button);body.append(line);}
  },dispose(){lifetime.abort();host.before(heading);},setItems(next){
    const snapshot=JSON.stringify(next);if(snapshot===lastSnapshot)return;lastSnapshot=snapshot;
    const openMenus=new Set([...host.querySelectorAll("[data-object-id] details[open]")].map(el=>el.closest("[data-object-id]")?.dataset.objectId));
    const drafts=[...host.querySelectorAll("[data-purchase-url]")].map(el=>({id:el.closest("[data-object-id]")?.dataset.objectId,value:el.value,focused:el===document.activeElement}));
    rows=[...next].sort((a,b)=>b.createdAt.localeCompare(a.createdAt));
    workspace.setItems(rows);
    for(const el of host.querySelectorAll("[data-object-id] details"))if(openMenus.has(el.closest("[data-object-id]")?.dataset.objectId))el.open=true;
    for(const el of host.querySelectorAll("[data-purchase-url]")){const draft=drafts.find(d=>d.id===el.closest("[data-object-id]")?.dataset.objectId);if(draft){el.value=draft.value;if(draft.focused)el.focus({preventScroll:true});}}
  }};
}
