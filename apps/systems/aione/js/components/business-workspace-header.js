// Shared workspace chrome: business identity, operations and views. No domain transitions.
const escape = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export function businessWorkspaceHeader({title, identity, status, connection, actions, more, tabs, contextualActions='', representativeImage=false}) {
  return `<header class="sw-workspace-header"><div class="sw-workspace-identity"><div>${representativeImage ? '<div data-workspace-image hidden></div>' : ""}<h1>${escape(title)}</h1>${identity}</div><div data-workspace-status>${status}</div></div><div class="sw-workspace-operations"><span data-workspace-connection>${escape(connection)}</span><div class="sw-toolbar">${actions}<details class="sw-more"><summary>更多操作</summary><div data-stage-two-actions>${more}</div></details></div></div><nav class="sw-workspace-tabs" aria-label="选品工作区">${tabs}</nav>${contextualActions}</header>`;
}
export function selectionHeaderStatus(record) {
  const job = record?.jobs?.[0];
  const stage = record?.erpResult?.stage;
  return {
    severity: job?.status === 'failed' ? 'error' : ['queued','processing'].includes(job?.status) ? 'warning' : 'normal',
    conclusion: record?.pool?.state === 'abandoned' ? '放弃选品' : ({draft:'待确认',number_pending:'已确认 · 货号待处理',confirmed:'已确认',submitting:'已确认',submitted:'已确认',erp_pending:'已确认',abandoned:'放弃选品'})[record?.status] || '待确认',
    intake: stage === 'item_created' ? `建档成功 · ${record.erpResult.skuCount ?? 0}个SKU`
      : job?.status === 'failed' ? `建档失败：${job.result?.message || '请展开ERP处理记录'}`
      : ['queued','processing'].includes(job?.status) ? '处理中' : '未提交',
  };
}

// Mirrors the existing media control; no second asset, fetch or storage.
export function syncWorkspaceRepresentativeImage(root, source) {
  const slot=root.querySelector('[data-workspace-image]');if(!slot)return;
  slot.replaceChildren();slot.hidden=!source;
  if(!source)return;
  const button=document.createElement('button');button.type='button';button.className='sw-workspace-representative';button.title='放大商品代表图片';button.setAttribute('aria-label','放大商品代表图片');
  const image=source.querySelector('img').cloneNode(true);button.append(image);button.onclick=()=>source.click();slot.append(button);
}

// Opt-in collection header: measured content height, no page-specific pixel offsets.
export function pinBusinessWorkspaceHeader(host,{nodes,signal}={}){
 const header=document.createElement('div');header.className='miwa-business-pinned-header';
 host.prepend(header);for(const node of nodes||[])if(node)header.append(node);
 host.classList.add('miwa-business-pinned-workspace');
 const measure=()=>host.style.setProperty('--business-header-height',header.getBoundingClientRect().height+'px');
 const observer=new ResizeObserver(measure);observer.observe(header);measure();
 signal?.addEventListener('abort',()=>observer.disconnect(),{once:true});
 return header;
}
