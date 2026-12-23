/* ========================================
   Flow Component｜统一流程组件
   支持静态流程、可点击筛选、节点数量与当前状态。
======================================== */
const esc = (value) => String(value ?? "").replace(/[&<>'"]/g, (char) => ({ "&":"&amp;", "<":"&lt;", ">":"&gt;", "'":"&#39;", '"':"&quot;" }[char]));

import {renderSemanticIcons} from '../config/semantic-icons.js';
export function renderFlow(host, steps = [], options = {}) {
  if (!host) return;
  const rows = Array.isArray(steps) ? steps : [];
  const activeKey = options.activeKey ?? "";
  host.classList.add("miwa-business-flow");
  host.classList.toggle('miwa-business-flow--compact',options.compact===true);
  host.classList.toggle('miwa-business-flow--route',options.route===true);
  host.classList.toggle('miwa-business-flow--navigation',options.navigation===true);
  host.classList.toggle('miwa-business-flow--chevron',options.variant==='chevron');
  host.classList.toggle('miwa-business-flow--sublevel',options.level>0);
  if(options.navigation){
    host.style.setProperty('--flow-steps',rows.length);
    host.innerHTML=`<ol class="miwa-flow-navigation">${rows.map(step=>`<li><${step.clickable?'button':'span'} ${step.clickable?`type="button" data-flow-key="${esc(step.key)}" aria-pressed="${activeKey===step.key}"`: 'tabindex="0"'} class="miwa-flow-node${activeKey===step.key?' is-active':''}" data-tooltip="${esc(step.description)}"><i data-icon="${esc(step.icon)}" aria-hidden="true"></i><span>${esc(step.label)}</span></${step.clickable?'button':'span'}></li>`).join('')}</ol>`;
    renderSemanticIcons(host);host.onclick=e=>{const b=e.target.closest('[data-flow-key]');if(b)options.onSelect?.(b.dataset.flowKey);};return;
  }
  if(options.route){
    const groups=[];
    rows.forEach((step,index)=>{const previous=groups.at(-1);if(previous?.actor===step.actor)previous.count++;else groups.push({actor:step.actor,start:index,count:1});});
    host.innerHTML=`<div class="miwa-flow-responsibilities">${groups.map(g=>`<span style="grid-column:${g.start+1}/span ${g.count}">${esc(g.actor)}</span>`).join('')}</div><ol class="miwa-flow-route">${rows.map((step,index)=>`<li class="miwa-business-flow__step${index===rows.length-1?' is-result':''}"><small>${String(index+1).padStart(2,'0')}</small><strong>${esc(step.label)}</strong><span>${esc(step.description)}</span></li>`).join('')}</ol>`;
    host.style.setProperty('--flow-steps',rows.length);return;
  }
  host.innerHTML = rows.map((raw, index) => {
    const step = typeof raw === "string" ? { label: raw } : (raw || {});
    const label = step.label || "";
    const key = String(step.key ?? index);
    const active = Boolean(step.active) || (activeKey !== "" && String(activeKey) === key);
    const count = step.count;
    const clickable = Boolean(step.clickable || options.clickable);
    const tag = clickable ? "button" : "span";
    const attrs = clickable ? `type="button" data-flow-key="${esc(key)}" aria-pressed="${active ? "true" : "false"}"` : "";
    return `<${tag} class="miwa-business-flow__step${active ? " is-active" : ""}" ${attrs}><small>${String(index + 1).padStart(2, "0")}</small>${options.compact&&step.icon?`<i data-icon="${esc(step.icon)}" aria-hidden="true"></i>`:''}<span>${esc(label)}${options.compact&&step.actor?`<em>${esc(step.actor)}</em>`:''}</span>${count !== undefined ? `<b>${esc(count)}</b>` : ""}</${tag}>`;
  }).join("");
  if(options.compact)renderSemanticIcons(host);
}

// Hierarchical presentation of declared facts, not a workflow executor.
// relation/dependencies describe sequence, parallel and conditional branches without enforcing them.
export function renderBusinessProgress(host,nodes=[],options={}) {
  host.replaceChildren();
  const chevron=options.variant==='chevron';
  host.classList.toggle('miwa-business-progress--chevron',chevron);
  const draw=(target,items,depth=0)=>{
    const flow=document.createElement('div');target.append(flow);renderFlow(flow,items,{compact:true,activeKey:depth?options.activeChild:options.activeKey,clickable:depth>0,variant:options.variant,level:depth});
    items.forEach((node,index)=>{const el=flow.children[index];if(!el)return;el.dataset.flowRelation=node.relation||'sequence';if(node.dependencies?.length)el.title='依赖：'+node.dependencies.join('、');});
    if(depth>=(options.maxDepth??2)-1)return;
    for(const node of items){if(!node.children?.length||depth===0&&node.key!==options.activeKey)continue;
      if(chevron){const section=document.createElement('section');section.className='miwa-flow-children';section.setAttribute('aria-label',node.childrenLabel||node.label+'业务阶段');target.append(section);draw(section,node.children,depth+1);continue;}
      const details=document.createElement('details');details.className='miwa-flow-children';details.open=options.expanded!==false;
      const summary=document.createElement('summary');summary.textContent=node.childrenLabel||node.label+'业务阶段';details.append(summary);target.append(details);
      summary.addEventListener('click',()=>options.onExpandedChange?.(!details.open));draw(details,node.children,depth+1);
    }
  };draw(host,nodes);
  host.onclick=e=>{const b=e.target.closest('button[data-flow-key]');if(b)options.onSelect?.(b.dataset.flowKey);};
}
