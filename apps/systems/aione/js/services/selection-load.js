/* global CSS */
// Selection reads have a deadline; mutations keep their existing request semantics.
export function readSelectionResource(load,{signal,timeoutMs=20000}={}) {
  const controller=new AbortController();
  let timer,expired=false;
  const cancel=()=>controller.abort(signal?.reason);
  signal?.addEventListener('abort',cancel,{once:true});
  if(signal?.aborted)cancel();
  const aborted=new Promise((_,reject)=>{
    const fail=()=>reject(expired?new Error('请求超时，请检查网络后重试'):new DOMException('已取消','AbortError'));
    controller.signal.addEventListener('abort',fail,{once:true});
    if(controller.signal.aborted)fail();
    timer=setTimeout(()=>{expired=true;controller.abort();},timeoutMs);
  });
  return Promise.race([Promise.resolve().then(()=>{if(controller.signal.aborted)throw new DOMException('已取消','AbortError');return load(controller.signal);}),aborted])
    .finally(()=>{clearTimeout(timer);signal?.removeEventListener('abort',cancel);});
}

// Only rendered cards/rows request images. A bounded queue never holds up business rendering.
// Update image slots, not the workspace, so focus, menus and selection remain intact.
export function createSelectionThumbnails({host,base,load,signal}) {
  const cache=new Map(),queue=[];let active=0;
  const keyOf=r=>r.id+':'+r.assets?.[0]?.id;
  function paint(node,entry){
    const slot=node?.querySelector('.sp-image,[data-selection-image]');if(!slot)return;
    if(!entry?.url){slot.textContent='暂无图片';return;}
    const img=document.createElement('img');img.alt='商品主图';img.decoding='async';
    img.onerror=()=>{entry.failed=true;slot.textContent='暂无图片';};
    if(entry.failed){slot.textContent='暂无图片';return;}
    if(slot.matches('[data-selection-image]')){img.width=56;img.height=56;}
    slot.textContent='暂无图片';
    img.onload=()=>{if(slot.isConnected&&!signal.aborted)slot.replaceChildren(img);};
    img.src=entry.url;
  }
  function pump(){
    while(active<4&&queue.length&&!signal.aborted){
      const {row,entry}=queue.shift(),key=keyOf(row);
      // A filter/page change may have removed this row while it was queued.
      if(!host.querySelector('[data-object-id="'+CSS.escape(String(row.id))+'"]')){cache.delete(keyOf(row));continue;}
      active++;
      void readSelectionResource(async requestSignal=>{
        const url=await load(base+'/records/'+encodeURIComponent(row.id)+'/assets/'+encodeURIComponent(row.assets[0].id)+'?size=thumbnail',{signal:requestSignal});
        if(requestSignal.aborted||signal.aborted){URL.revokeObjectURL(url);return null;}
        return url;
      },{signal,timeoutMs:12000}).then(url=>{entry.url=url;},()=>{entry.failed=true;}).finally(()=>{
        active--;entry.done=true;
        if(!signal.aborted)host.querySelectorAll('[data-object-id="'+CSS.escape(String(row.id))+'"]').forEach(node=>{if(node.dataset.selectionImageKey===key)paint(node,entry);});
        pump();
      });
    }
  }
  signal.addEventListener('abort',()=>{queue.length=0;for(const entry of cache.values())if(entry.url)URL.revokeObjectURL(entry.url);cache.clear();},{once:true});
  return {mount(row,node){
    if(!load||!row.assets?.[0]||signal.aborted){paint(node);return;}
    const key=keyOf(row);if(node)node.dataset.selectionImageKey=key;let entry=cache.get(key);
    if(!entry){entry={};cache.set(key,entry);queue.push({row,entry});}
    paint(node,entry);pump();
  }};
}
