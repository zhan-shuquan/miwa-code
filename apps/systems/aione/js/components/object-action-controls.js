// Presentation only. Callers must revalidate authorization/state before execution.
const esc = (s) =>
  String(s ?? "").replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ],
  );
export function objectActionControls(id, actions = []) {
  const button = (a) =>
    `<button data-object-action="${esc(a.id)}" data-object-id="${esc(id)}" class="${a.primary ? "pw-primary" : ""}">${esc(a.label)}</button>`;
  const primary = actions.filter((a) => a.primary);
  const secondary = actions.filter((a) => !a.primary);
  return (
    primary.map(button).join("") +
    (secondary.length
      ? `<details class="miwa-object-more"><summary>更多</summary><div class="miwa-workspace-popover">${secondary.map(button).join("")}</div></details>`
      : "")
  );
}
export function selectionActionBar(host, count, actions, onAction, onClear) {
  host.hidden = count === 0;
  host.innerHTML = count
    ? `<span>已选择 ${count} 件</span>${actions.map((a) => `<button data-selection-action="${esc(a.id)}">${esc(a.label)}</button>`).join("")}<button data-selection-clear>取消选择</button>`
    : "";
  host
    .querySelectorAll("[data-selection-action]")
    .forEach((b) => (b.onclick = () => onAction(b.dataset.selectionAction)));
  host
    .querySelector("[data-selection-clear]")
    ?.addEventListener("click", onClear);
}

export function objectActionHtml(action, item) {
  if (action.visible && !action.visible(item)) return "";
  if (action.disabled) {
    const label = typeof action.label === "function" ? action.label(item) : action.label;
    return `<span class="miwa-object-action-disabled" aria-disabled="true" title="${esc(label)}" aria-label="${esc(label)}">${action.icon ? `<span data-icon="${esc(action.icon)}" aria-hidden="true"></span>` : ""}${action.iconOnly?"":esc(label)}</span>`;
  }
  if (action.groups) {
    const groups=action.groups.map(group=>{const items=group.items.map(child=>objectActionHtml(child,item)).join('');return items?`<section data-action-group="${esc(group.key)}" aria-label="${esc(group.label)}"><small>${esc(group.label)}</small>${items}</section>`:'';}).join('');
    return `<details class="miwa-object-actions-menu miwa-object-actions-menu--grouped"><summary title="更多操作" aria-label="更多操作">⋯</summary><div class="miwa-object-grouped-menu">${groups}</div></details>`;
  }
  if (action.items) {
    const items = action.items.map(child => objectActionHtml(child, item)).join("");
    return items ? `<details class="miwa-object-actions-menu"><summary aria-label="更多操作">⋯</summary>${items}</details>` : "";
  }
  if(action.icon){return `<button type="button" class="miwa-object-icon-action" data-object-action="${esc(action.key)}" data-object-id="${esc(item.id)}" title="${esc(action.label)}" aria-label="${esc(action.label)}"><span data-icon="${esc(action.icon)}"></span></button>`;}
  const label = typeof action.label === "function" ? action.label(item) : action.label;
  const href = typeof action.href === "function" ? action.href(item) : action.href;
  if (href) return `<a class="${action.primary ? "miwa-object-primary" : ""}" ${action.exposeActionKey?`data-object-action="${esc(action.key||"open")}"`:""} href="${esc(href)}" ${action.external ? 'target="_blank" rel="noopener noreferrer"' : ""}>${esc(label || "打开")}</a>`;
  return `<button type="button" class="${action.primary ? "miwa-object-primary" : action.danger ? "miwa-object-danger" : ""}" data-object-action="${esc(action.key || "action")}" data-object-id="${esc(item.id || "")}">${esc(label || "操作")}</button>`;
}

// Read-only object facts use the existing anchored dialog styling and native focus handling.
export function openObjectReadPopover(anchor,title,render,{signal}={}) {
  const dialog=document.createElement('dialog');dialog.className='miwa-member-popover';
  const header=document.createElement('header'),label=document.createElement('strong'),close=document.createElement('button'),body=document.createElement('div');
  label.textContent=title;close.textContent='×';close.setAttribute('aria-label','关闭');body.dataset.dialogBody='';
  header.append(label,close);dialog.append(header,body);render(body);document.body.append(dialog);
  const rect=anchor.getBoundingClientRect();dialog.showModal();
  dialog.style.left=Math.max(8,Math.min(rect.left,window.innerWidth-dialog.offsetWidth-8))+'px';
  dialog.style.top=Math.max(8,Math.min(rect.bottom,window.innerHeight-dialog.offsetHeight-8))+'px';
  close.onclick=()=>dialog.close();
  dialog.addEventListener('close',()=>{dialog.remove();anchor.focus();},{once:true});
  dialog.addEventListener('click',e=>{if(e.target!==dialog)return;const b=dialog.getBoundingClientRect();if(e.clientX<b.left||e.clientX>b.right||e.clientY<b.top||e.clientY>b.bottom)dialog.close();});
  signal?.addEventListener('abort',()=>dialog.close(),{once:true});
  return dialog;
}

// Opt-in hints and native details dismissal; no business commands or new menu system.
export function mountObjectInteractionHints(root,{signal}={}) {
  let timer,anchor,tip;const id='miwa-hint-'+crypto.randomUUID();
  const hide=()=>{clearTimeout(timer);if(anchor)anchor.removeAttribute('aria-describedby');tip?.remove();tip=null;anchor=null;};
  const hint=target=>target?.closest?.('[data-tooltip],[title]');
  const show=target=>{const el=hint(target);if(!el||!root.contains(el)||el===anchor)return;hide();const text=el.dataset.tooltip||el.title;if(!text)return;el.dataset.tooltip=text;el.removeAttribute('title');anchor=el;
    timer=setTimeout(()=>{if(!el.isConnected)return hide();tip=document.createElement('div');tip.id=id;tip.className='miwa-interaction-tooltip';tip.setAttribute('role','tooltip');tip.textContent=text;document.body.append(tip);el.setAttribute('aria-describedby',id);const r=el.getBoundingClientRect(),b=tip.getBoundingClientRect();tip.style.left=Math.max(8,Math.min(r.left,window.innerWidth-b.width-8))+'px';tip.style.top=Math.max(8,r.bottom+b.height+8<window.innerHeight?r.bottom+6:r.top-b.height-6)+'px';},300);
  };
  root.addEventListener('pointerover',e=>show(e.target),{signal});
  root.addEventListener('pointerout',e=>{if(anchor&&!anchor.contains(e.relatedTarget))hide();},{signal});
  root.addEventListener('focusin',e=>show(e.target),{signal});root.addEventListener('focusout',hide,{signal});
  root.addEventListener('pointerdown',e=>{if(e.pointerType==='touch')show(e.target);},{signal});
  document.addEventListener('click',e=>{for(const menu of root.querySelectorAll('.miwa-object-actions-menu[open]'))if(!menu.contains(e.target)||e.target.closest('[data-object-action]'))menu.open=false;if(anchor&&!anchor.contains(e.target))hide();},{signal});
  root.addEventListener('toggle',e=>{const menu=e.target;if(!menu.matches?.('.miwa-object-actions-menu--grouped')||!menu.open)return;const panel=menu.querySelector('.miwa-object-grouped-menu'),r=menu.querySelector('summary').getBoundingClientRect();panel.style.left=Math.max(8,Math.min(r.right-panel.offsetWidth,window.innerWidth-panel.offsetWidth-8))+'px';panel.style.top=Math.max(8,Math.min(r.bottom+4,window.innerHeight-panel.offsetHeight-8))+'px';},{capture:true,signal});
  root.addEventListener('keydown',e=>{if(e.key==='Escape'){hide();const menu=e.target.closest('.miwa-object-actions-menu[open]');if(menu){menu.open=false;menu.querySelector('summary').focus();}}},{signal});
  window.addEventListener('scroll',hide,{capture:true,passive:true,signal});signal?.addEventListener('abort',hide,{once:true});
}
