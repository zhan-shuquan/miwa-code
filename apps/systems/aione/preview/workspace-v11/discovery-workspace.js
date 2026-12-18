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
export function mountDiscoveryWorkspace({root,host,me,modal,command,reload,fetchRecords}){
  let rows=[],state='mine';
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
  renderFlow(flow,['发现商品','认领筛选','1688找同款','加入1688选品库','提交商品表格','自动导入选品池'].map((label,i)=>({label,actor:i===5?'系统自动':'员工操作',description:['寻找商品机会','判断开发潜力','匹配采购货源','收藏目标商品','下载并提交资料','完成初次筛选'][i]})),{route:true});
  const folder=document.createElement('p');folder.className='miwa-discovery-submission';
  const folderUrl=me.submissionFolder?.url;
  if(typeof folderUrl==='string'&&/^https:\/\/drive\.google\.com\/drive\/folders\/[\w-]+$/.test(folderUrl))folder.innerHTML=`<a href="${esc(folderUrl)}" target="_blank" rel="noopener noreferrer">📁 我的资料提交文件夹 · ${esc(me.personId)} ↗</a>`;
  else folder.textContent='我的资料提交文件夹尚未配置，请使用导入提交商品表格。';
  host.append(folder);
  const stateBar=document.createElement('nav');stateBar.className='miwa-workspace-tabs miwa-workspace-tabs--underline';stateBar.setAttribute('aria-label','业务状态');
  const status=document.createElement('p');status.setAttribute('role','status');status.hidden=true;host.append(stateBar,status);
  const matches=(r,key)=>key==='all'||(key==='mine'?mine(r):key==='available'?canClaim(r):!!r.libraryCompletion);
  const searchText=r=>[r.discoveryNo,r.selectionNo,r.title,...r.sources.map(s=>s.url),r.discovererName].join(' ');
  const matchesFilters=(r,s)=>(me.role!=='external'||r.discoverer===me.personId)&&(!s.filters.channel||r.sources[0]?.channelId===s.filters.channel)&&searchText(r).toLowerCase().includes(s.query.toLowerCase());
  const internal=me.role!=='external';
  const pending=r=>!r.libraryCompletion&&!r.selectionId;
  const mine=r=>internal&&pending(r)&&r.owner===me.personId;
  const canClaim=r=>internal&&pending(r)&&!r.owner;
  const canDelete=mine;
  const purchase=r=>r.purchaseSource?.url||(r.sources||[]).find(s=>s.channelId==='1688')?.url||'';
  const progress=r=>r.libraryCompletion?'已进入选品池':!r.owner?'待认领':purchase(r)?'待提交资料／等待接收':'待筛选 · 找1688同款';
  const deletion={key:'delete',label:'删除',icon:'trash',visible:canDelete};
  const fields=[
    {label:'发现渠道',value:r=>channels.find(c=>c.id===r.sources[0]?.channelId)?.name||'其他来源',link:r=>r.sources[0]?.url},
    {label:'发现人',value:r=>r.discovererName||r.discoverer},
    {label:'发现时间',value:r=>date(r.createdAt)},
    {label:'认领人',visible:r=>!!r.owner,value:r=>r.ownerName||r.owner},
    {label:'认领时间',visible:r=>!!r.claimedAt,value:r=>r.claimedAt?date(r.claimedAt):'—'},
    {label:'1688商品链接',visible:r=>!!r.owner||!!purchase(r),value:purchase,renderHtml:r=>purchase(r)?`<a href="${esc(purchase(r))}" target="_blank" rel="noopener noreferrer">${r.sources[0]?.channelId==='1688'?'原始1688商品':'已关联1688同款'} ↗</a>`:mine(r)?'<span class="miwa-object-field-editor"><input data-purchase-url type="url" aria-label="1688同款商品链接" placeholder="粘贴1688同款链接"><button data-object-action="candidate">保存链接</button></span>':'等待认领人粘贴同款链接'},
    {label:'关联选品编号',visible:r=>!!r.selectionNo,value:r=>r.selectionNo,renderHtml:r=>`<span data-related-selection>${esc(r.selectionNo)}</span>`},
    {label:'完成时间',visible:r=>!!r.libraryCompletion,value:r=>r.libraryCompletion?date(r.libraryCompletion.at):'—'},
    {label:'业务结果',wrap:true,value:progress},
    {label:'下一步',wrap:true,visible:pending,value:r=>!r.owner?'认领商品后判断经营潜力。':!purchase(r)?'有价值则寻找并粘贴1688同款；无价值可删除。':'加入1688选品库并导出表格，选择直接导入或上传本人Drive目录。已上传则等待自动接收，无需重复提交。'},
  ];
  const actions=[{key:'claim',label:'认领',primary:true,visible:canClaim},{key:'unclaim',label:'取消认领',visible:mine},{key:'claimed',label:'已被认领',icon:'lock',disabled:true,visible:r=>internal&&pending(r)&&!!r.owner&&r.owner!==me.personId}];
  const workspace=createObjectWorkspace(host,{
    pageId:'discovery-final:'+me.personId,views:['card','list'],toolbarMode:'adaptive',allowImport:internal,allowExport:!!fetchRecords,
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
    filters:[{key:'channel',label:'发现渠道',allLabel:'全部渠道',options:channels.map(c=>({value:c.id,label:c.name}))}],
    filterItem:(r,s)=>matches(r,state)&&matchesFilters(r,s),
    onVisibleItems:()=>drawTabs(),
    batch:!internal?null:{canSelect:r=>canClaim(r)||mine(r),canConfirm:canClaim,label:'认领',onConfirm:records=>act(records,'claim'),secondaryActions:[{key:'unclaim',label:'取消认领',canConfirm:mine,onConfirm:records=>act(records,'unclaim')},{key:'delete',label:'删除',canConfirm:mine,onConfirm:records=>remove(records,true)}]},
    searchText,searchPlaceholder:'搜索商品机会',
    card:{variant:'rich-media',density:'compact',naturalHeight:true,adaptiveFields:true,media:false,hideState:true,headerActions:[deletion],resultLabel:r=>r.libraryCompletion?'已进入选品池':'',title:r=>r.discoveryNo||'商品发现',sourceHref:r=>r.sources[0]?.url,
      type:()=>'',
      state:progress,metaFields:fields,actions},
    list:{density:'compact',fields:[{label:'发现编号',width:140,value:r=>r.discoveryNo},...fields.map(f=>({...f,width:150})),{label:'操作',width:190,className:'miwa-table-actions',actions:[...actions,deletion],result:r=>r.libraryCompletion?'已进入选品池':''}],actions:[]},
    mountActions:({item:r,host:footer})=>{
      const card=footer.closest('[data-object-id]');
      for(const button of card.querySelectorAll('[data-object-action]'))button.onclick=async()=>{
        button.disabled=true;
        try{const action=button.dataset.objectAction;if(action==='delete')await remove([r]);else await act([r],action,action==='candidate'?{url:card.querySelector('[data-purchase-url]').value.trim()}:{});}
        catch(e){status.hidden=false;status.textContent=e.message;button.disabled=false;}
        finally{if(button.isConnected)button.disabled=false;}
      };
      if(r.libraryCompletion)card.classList.add('is-complete');
      void relatedSelection(r).then(value=>{
        if(!value||!card.isConnected)return;
        mountRelatedObject(card,{id:value.id,label:value.selectionNo,imageUrl:value.sourceFacts?.image,href:'/#/product-home?view=entry&id='+encodeURIComponent(value.id)});
      });
    },
  });
  async function remove(records,batch=false){
    if(records.some(r=>!canDelete(r)))throw Error('仅可删除本人认领、尚未进入选品池的记录');
    if(!await new Promise(resolve=>{const d=modal(batch?'确认批量删除':'确认删除'),body=d.querySelector('[data-dialog-body]');const p=document.createElement('p');p.textContent='确认删除 '+records.length+' 条待处理记录？取消认领仅释放处理权，不会删除记录。';const yes=document.createElement('button');yes.textContent='删除 '+records.length+' 条';body.append(p,yes);let accepted=false;yes.onclick=()=>{accepted=true;d.close();};d.addEventListener('close',()=>resolve(accepted),{once:true});}))return false;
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
  return {setItems(next){
    const drafts=[...host.querySelectorAll("[data-purchase-url]")].map(el=>({id:el.closest("[data-object-id]")?.dataset.objectId,value:el.value,focused:el===document.activeElement}));
    rows=[...next].sort((a,b)=>b.createdAt.localeCompare(a.createdAt));
    workspace.setItems(rows);
    for(const el of host.querySelectorAll("[data-purchase-url]")){const draft=drafts.find(d=>d.id===el.closest("[data-object-id]")?.dataset.objectId);if(draft){el.value=draft.value;if(draft.focused)el.focus({preventScroll:true});}}
  }};
}
