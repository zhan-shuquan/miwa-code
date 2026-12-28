import {aioneApi} from '../services/aione-api-client.js';
import {createWorkHomeV11Service} from '../services/work-home-v11-service.mjs';
import {HOME_REGISTRY} from '../config/home-registry.js';
// Phase 1 UI acceptance only. Keep the existing shell and work services intact.
const frameId = "aione-work-v11-frame";
const styleId = "aione-work-v11-shell-style";

export function mountWorkHomeV11(host,{live=false}={}) {
  if (!host) throw new Error("Work Home host missing");
  if (!document.getElementById(styleId)) {
    const sheet = document.createElement("style");
    sheet.id = styleId;
    sheet.textContent = `
      .app-body:has(#${frameId}) { display: flex !important; min-width: 0 !important; gap: 0 !important; }
      .app-body:has(#${frameId}) > #sidebar-host,
      .app-body:has(#${frameId}) > #aside-host { display: none !important; }
      .app-body:has(#${frameId}) > .app-main,
      .app-main:has(#${frameId}) > #app-main-host {
        flex: 1 1 auto !important; width: 100% !important; max-width: none !important;
        min-width: 0 !important; padding: 0 !important; margin: 0 !important;
      }
      #${frameId} { display: block; width: 100%; border: 0; min-height: 320px; background: #f8f8f5; }
    `;
    document.head.append(sheet);
  }
  const frame = document.createElement("iframe");
  frame.id = frameId;
  frame.title = live ? "AIONE 我的工作" : "AIONE 个人工作之家 V1.1 交互预览";
  frame.setAttribute("sandbox", "allow-scripts allow-same-origin allow-forms allow-downloads allow-modals allow-popups allow-popups-to-escape-sandbox");
  const url=new URL("../../pages/work-home/v11-preview.html", import.meta.url);
  if(live)url.searchParams.set('workHomeLive','1');
  const listing=new URLSearchParams(location.hash.split('?')[1]).get('listing');
  if(live&&listing!==null)url.searchParams.set('listing',listing);
  frame.src=url.href;
  const service=createWorkHomeV11Service(aioneApi);
  const homes=Object.fromEntries(Object.values(HOME_REGISTRY).map(h=>[h.label,h.id]));
  const operations=new Set(['create','start','savePlan','saveEvidence','complete','download']);
  const receive=async e=>{
    if(!live||!frame.isConnected||e.source!==frame.contentWindow||e.origin!==url.origin||e.data?.channel!=='aione-work-v11')return;
    const {id,op,args}=e.data;
    if(typeof id!=='string'||!Array.isArray(args))return;
    const send=data=>frame.contentWindow?.postMessage({channel:'aione-work-v11-result',id,...data},url.origin);
    try{
      let result;
      if(op==='load'){
        const list=await service.list();
        const owned=list.items.filter(w=>w.metadata?.manualWork&&w.ownerPersonId===list.personId&&['pending','in_progress','completed'].includes(w.status));
        const details=await Promise.all(owned.map(w=>service.detail(w.id)));
        result={homes,details,personId:list.personId};
      }else if(operations.has(op)){result=await service[op](...args);}
      else throw new Error('不支持此操作');
      send({ok:true,result});
    }catch(error){send({ok:false,error:error.message||'操作失败',status:error.status||error.statusCode});}
  };
  if(live)window.addEventListener('message',receive);
  host.replaceChildren(frame);
  const fit = () => {
    if (!frame.isConnected) return;
    const vh = window.visualViewport?.height || window.innerHeight;
    const bottom = document.getElementById("mobile-bottom-host");
    const desktopFooter = document.getElementById("desktop-footer-host");
    const bottomHeight = (bottom?.getBoundingClientRect().height || 0) + (desktopFooter?.getBoundingClientRect().height || 0);
    frame.style.height = Math.max(320, Math.floor(vh - Math.max(0, frame.getBoundingClientRect().top) - bottomHeight)) + "px";
  };
  const resize = new ResizeObserver(fit);
  for (const id of ["desktop-header-host","mobile-topbar-host","mobile-info-host","mobile-bottom-host","desktop-footer-host"]) {
    const elem = document.getElementById(id);
    if (elem) resize.observe(elem);
  }
  window.addEventListener("resize", fit);
  window.visualViewport?.addEventListener("resize", fit);
  const cleanup = new MutationObserver(() => {
    if (frame.isConnected) return;
    resize.disconnect();
    window.removeEventListener("message",receive);
    window.removeEventListener("resize", fit);
    window.visualViewport?.removeEventListener("resize", fit);
    cleanup.disconnect();
  });
  cleanup.observe(host, {childList: true});
  requestAnimationFrame(fit);
}

