import {renderSemanticIcons} from '../config/semantic-icons.js';
// Opt-in composition of existing controls, driven by actual Main width.
export function mountAdaptiveWorkspaceToolbar(section,{moreActions=[],primaryFilterKey,compactSearch=false,responsiveToolbar=false,toolbarActions={}}={}) {
  section.classList.add('miwa-workspace-adaptive');
  section.querySelector('.miwa-level2-block__head').hidden=true;
  const bar=section.querySelector('.miwa-universal-workspace__toolbar');
  const decorate=(node,label,icon)=>{
    node.title=label;node.setAttribute('aria-label',label);
    node.innerHTML=`<span data-icon="${icon}" aria-hidden="true"></span><span class="miwa-toolbar-label"></span>`;
    node.lastElementChild.textContent=label;
  };
  const disclosure=(label,icon,attribute)=>{
    const el=document.createElement('details');el.dataset[attribute]='';
    const summary=document.createElement('summary');decorate(summary,label,icon);
    const panel=document.createElement('div');panel.className='miwa-workspace-popover';el.append(summary,panel);return el;
  };
  if(compactSearch)bar.classList.add('miwa-toolbar-compact-search');
  if(primaryFilterKey){const primary=[...section.querySelectorAll('[data-workspace-filter-key]')].find(el=>el.dataset.workspaceFilterKey===primaryFilterKey);if(primary){primary.classList.add('miwa-toolbar-primary-filter');bar.querySelector('.miwa-object-search').after(primary);}}
  const filter=disclosure('筛选','filter','workspaceFilters');
  const group=section.querySelector('[data-workspace-filter-group]');group.before(filter);filter.lastElementChild.append(group);
  group.querySelectorAll('select,input').forEach(select=>{if(select.type==='hidden')return;const label=document.createElement('label');label.textContent=select.getAttribute('aria-label');select.before(label);label.append(select);});
  const sorting=disclosure('排序','sort','workspaceSorting'),sort=section.querySelector('[data-workspace-sort]');sort.before(sorting);sorting.lastElementChild.append(sort);
  const imp=section.querySelector('[data-workspace-import]'),exp=section.querySelector('[data-workspace-export]');
  decorate(imp,'导入','arrowUp');decorate(exp,'导出','arrowDown');
  const views=section.querySelector('[data-workspace-view-switch]'),columns=views.querySelector('[data-card-column-switch]');
  if(columns){const label=document.createElement('label');label.className='miwa-toolbar-card-control';label.title='卡片及列数';label.innerHTML='<span data-icon="apps" aria-hidden="true"></span>';columns.before(label);label.append(columns);for(const option of columns.options)option.textContent=option.value+'列';}
  const list=views.querySelector('[data-workspace-view="list"]');if(list)decorate(list,'列表','work');
  const more=disclosure('更多操作','more','workspaceMore');bar.append(more);
  more.querySelector('.miwa-toolbar-label').hidden=true;
  more.lastElementChild.append(section.querySelector('[data-workspace-reset]'));
  for(const action of moreActions){const button=document.createElement('button');button.type='button';if(action.key)button.dataset.workspaceAction=action.key;button.textContent=action.label;button.onclick=()=>{more.open=false;action.onClick();};more.lastElementChild.append(button);}
  renderSemanticIcons(bar);
  if(responsiveToolbar){
    const card=views.querySelector('.miwa-toolbar-card-control');
    if(card)bar.insertBefore(card,more);if(list)bar.insertBefore(list,more);views.hidden=true;
    const controls=[['primary-filter',bar.querySelector('.miwa-toolbar-primary-filter'),5,110],['group',bar.querySelector('[data-workspace-group]'),15,50],['filter',filter,10,100],['sort',sorting,20,30],['import',imp,30,90],['export',exp,40,20],['card',card,50,80],['list',list,60,70],['reset',section.querySelector('[data-workspace-reset]'),90,0,'menu'],...moreActions.map((a,i)=>[a.key,more.querySelector('[data-workspace-action="'+a.key+'"]'),100+i,0,'menu'])];
    const measured=mountMeasuredActions(bar,more,controls,toolbarActions);
    return {...measured,attachBatch(){const batch=bar.querySelector('[data-workspace-batch]');if(!batch)return;decorate(batch.querySelector('[data-batch-enter]'),'批量操作','category');renderSemanticIcons(batch);measured.register('batch',batch,70,60);}};
  }
  const slots=[sorting,imp,exp,...(primaryFilterKey?[filter]:[])].map(node=>{const marker=document.createComment('toolbar-position');node.before(marker);return {node,marker};});
  let lastWidth=-1;
  const update=()=>{
    const width=Math.round(bar.getBoundingClientRect().width);if(width===lastWidth)return;lastWidth=width;
    bar.dataset.density=width<850?'icons':'labels';
    for(const {node,marker} of slots){if((node===filter?width<500:width<540)||(width<640&&node===exp))more.lastElementChild.prepend(node);else marker.after(node);}
  };
  const observer=new ResizeObserver(update);observer.observe(bar);update();
  const lifetime=new MutationObserver(()=>{if(!section.isConnected){observer.disconnect();lifetime.disconnect();}});lifetime.observe(document.body,{childList:true,subtree:true});
  section.addEventListener('click',event=>{const active=event.target.closest('details');bar.querySelectorAll('details[open]').forEach(el=>{if(el!==active&&!el.contains(active))el.open=false;});});
  section.addEventListener('keydown',event=>{if(event.key==='Escape'){const active=event.target.closest('details[open]');if(active){active.open=false;active.querySelector('summary').focus();}}});
  renderSemanticIcons(bar);
  return {attachBatch(){const batch=bar.querySelector('[data-workspace-batch]');if(!batch)return;more.before(batch);decorate(batch.querySelector('[data-batch-enter]'),'批量操作','category');renderSemanticIcons(batch);}};
}

// Measurement is opt-in on the existing toolbar. Move original controls, never clone handlers.
function mountMeasuredActions(bar,more,controls,configuration) {
  bar.dataset.toolbarLayout='measured';
  const panel=more.lastElementChild,search=bar.querySelector('.miwa-object-search');
  const entries=[],abort=new AbortController();let frame=0,dirty=true,lastWidth=-1,disposed=false;
  const value=v=>typeof v==='function'?v():v;
  const config=e=>({...e.defaults,...configuration[e.key]});
  const register=(key,node,order,priority,placement='auto')=>{if(!node)return;node.dataset.toolbarKey=key;entries.push({key,node,defaults:{order,priority,placement}});schedule(true);};
  const enabled=e=>value(config(e).enabled)!==false;
  const permitted=e=>value(config(e).permitted)!==false;
  const observe=()=>mutations.observe(bar,{subtree:true,childList:true,characterData:true,attributes:true,attributeFilter:['hidden','disabled','class']});
  function layout(){
    frame=0;if(disposed)return;
    const style=window.getComputedStyle(bar),width=bar.clientWidth-(parseFloat(style.paddingLeft)||0)-(parseFloat(style.paddingRight)||0);if(width<=0)return;
    if(!dirty&&Math.abs(lastWidth-width)<.5)return;dirty=false;lastWidth=width;
    mutations.disconnect();
    const focused=document.activeElement;
    const sorted=[...entries].sort((a,b)=>(config(a).order??0)-(config(b).order??0));
    for(const e of sorted){
      e.node.dataset.toolbarPermitted=String(permitted(e));e.node.setAttribute('aria-disabled',String(!enabled(e)));
      // Keep domain-owned native disabled flags intact; toolbar enablement is an additional guard.
    }
    // The existing selection mode keeps its original controls and eligibility rules.
    if(bar.classList.contains('is-selecting')){const batch=entries.find(e=>e.key==='batch');if(batch)more.before(batch.node);observe();return;}
    const candidates=sorted.filter(e=>permitted(e)&&!e.node.hidden&&config(e).placement!=='menu');
    for(const e of sorted){if(candidates.includes(e))more.before(e.node);else panel.append(e.node);}
    bar.dataset.density='labels';
    const gap=parseFloat(style.columnGap)||0,scale=bar.getBoundingClientRect().width/bar.offsetWidth||1;
    const measuredWidth=node=>node.getBoundingClientRect().width/scale;
    const fixed=measuredWidth(search)+measuredWidth(more)+gap;
    const fits=rows=>fixed+rows.reduce((n,e)=>n+measuredWidth(e.node)+gap,0)<=width-2;
    if(!fits(candidates))bar.dataset.density='icons';
    const widths=new Map(candidates.map(e=>[e,measuredWidth(e.node)]));
    let used=fixed+candidates.reduce((n,e)=>n+widths.get(e)+gap,0);
    const overflow=new Set();
    for(const e of [...candidates].sort((a,b)=>(config(a).priority??0)-(config(b).priority??0)||(config(b).order??0)-(config(a).order??0))){if(used<=width-2)break;overflow.add(e);used-=widths.get(e)+gap;}
    for(const e of sorted){const direct=candidates.includes(e)&&!overflow.has(e);e.node.dataset.toolbarPlacement=direct?'direct':'menu';if(!direct)panel.append(e.node);}
    // Native details and original controls preserve keyboard access and one business handler.
    if(focused&&bar.contains(focused)&&focused!==document.activeElement){if(panel.contains(focused)&&!more.open)more.querySelector('summary').focus({preventScroll:true});else focused.focus({preventScroll:true});}
    bar.dataset.visibleActions=String(candidates.length-overflow.size);observe();
  }
  function schedule(force=false){if(disposed)return;dirty=dirty||force;if(!frame)frame=window.requestAnimationFrame(layout);}
  const mutations=new MutationObserver(()=>schedule(true));
  const size=new ResizeObserver(()=>schedule());size.observe(bar);
  const lifetime=new MutationObserver(()=>{if(!bar.isConnected)dispose();});lifetime.observe(document.body,{subtree:true,childList:true});
  function dispose(){if(disposed)return;disposed=true;window.cancelAnimationFrame(frame);mutations.disconnect();size.disconnect();lifetime.disconnect();abort.abort();}
  for(const args of controls)register(...args);
  for(const type of ['click','change','keydown'])bar.addEventListener(type,event=>{const node=event.target.closest('[data-toolbar-key]'),e=entries.find(e=>e.node===node);if(e&&(!permitted(e)||!enabled(e))&&(type!=='keydown'||['Enter',' '].includes(event.key))){event.preventDefault();event.stopImmediatePropagation();}},{capture:true,signal:abort.signal});
  document.addEventListener('click',event=>{for(const menu of bar.querySelectorAll('details[open]'))if(!menu.contains(event.target))menu.open=false;if(panel.contains(event.target)&&event.target.closest('button')&&!event.target.closest('[data-batch-controls]'))more.open=false;},{signal:abort.signal});
  bar.addEventListener('keydown',event=>{if(event.key==='Escape'){const menu=event.target.closest('details[open]')||more;if(menu.open){menu.open=false;menu.querySelector('summary').focus();event.stopPropagation();}}},{signal:abort.signal});
  document.fonts?.ready.then(()=>schedule(true));observe();schedule(true);
  return {register,refresh:()=>schedule(true),setAction(key,changes){configuration[key]={...configuration[key],...changes};schedule(true);},dispose};
}
