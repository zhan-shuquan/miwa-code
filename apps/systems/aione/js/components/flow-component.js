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
