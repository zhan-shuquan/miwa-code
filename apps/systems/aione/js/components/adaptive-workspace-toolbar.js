import {renderSemanticIcons} from '../config/semantic-icons.js';
// Opt-in composition of existing controls, driven by actual Main width.
export function mountAdaptiveWorkspaceToolbar(section,{moreActions=[],primaryFilterKey,compactSearch=false}={}) {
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
