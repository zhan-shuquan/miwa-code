import { openMaterialImport } from "./material-import.js";
import { initSelectionWorkspace } from "../../js/pages/selection-workspace.js";
import { createMatureAdapter } from "./mature-adapter.js";
let active, currentSubject, currentAdapter, activeReadOnly=false;
export const canLeaveMature = () => !active?.hasUnsavedAssessment();
export function disposeMature(){if(active && currentSubject && !activeReadOnly){const record=active.getRecord();currentSubject.workspaceSummary={status:record?.status,erpStatus:record?.jobs?.at(-1)?.status||"not_submitted"};currentSubject.data=active.getData();currentAdapter.setDraft(currentSubject.data);currentSubject.title=currentSubject.data.custom_商品长标题中文||currentSubject.title;currentSubject.skus=currentSubject.data.skus||[];currentSubject.images=currentAdapter.getImages();}active?.dispose();active=null;}
export async function mountMature(host,subject,{before=false,tab=0,onReady,readOnly=false,identity,ownerName,selectorName}={}) {
 const adapter=createMatureAdapter(subject,{readOnly,identity,ownerName,selectorName}); currentAdapter=adapter;
 await initSelectionWorkspace(host,"entry",{...adapter,preserveRoute:true,messagePrefix:"【隔离模拟，未写入ERP】",query:new URLSearchParams({id:subject.id}).toString(),onReady:controller=>{
  if(!host.isConnected){controller.dispose();return;}
  active=controller; currentSubject=subject;activeReadOnly=readOnly;
  const {content}=controller;
  const header=content.querySelector(".sw-workspace-header");
  if(!before){
   const media=content.querySelector(".sw-media-field"),identity=header.querySelector(".sw-workspace-identity");
   if(media)identity.prepend(media);
   header.classList.add("sw-unified-mature");
   header.querySelector("h1").textContent=controller.getData().custom_商品长标题中文 || subject.title || "待整理商品";
   const manual=content.querySelector(".sw-info-manual");
   if(manual){const row=document.createElement("div");row.className="sw-unified-source-row";for(const key of ["sourceUrl","custom_商品长标题中文"]){const field=manual.querySelector('[data-field="'+key+'"]')?.closest(".sw-field");if(field)row.append(field);}manual.prepend(row);}
   content.querySelector(".sw-info-top")?.classList.add("sw-unified-info");
  }
  const updateIdentity=()=>{if(before)return;const data=controller.getData();header.querySelector("h1").textContent=data.custom_商品长标题中文||subject.title||"待整理商品";let sku=header.querySelector("[data-unified-sku]");if(!sku){sku=document.createElement("span");sku.dataset.unifiedSku="";header.querySelector("[data-workspace-status]").append(sku);}sku.textContent="SKU："+(data.skus||[]).filter(s=>s.selected!==false).length;};
  content.addEventListener("click",()=>queueMicrotask(updateIdentity));content.addEventListener("input",updateIdentity);content.addEventListener("change",updateIdentity);updateIdentity();
  if(readOnly)content.querySelectorAll("input,select,textarea,button:not([data-workspace-tab]):not([data-back-list]):not(.sw-image-open)").forEach(el=>el.disabled=true);
  controller.switchTab(["entry","specifications","profit","market","sample"][tab]||"entry");
  onReady?.(controller);
 }});
}

export async function mountPersistentMature(host,id,transport){
 await initSelectionWorkspace(host,"entry",{...transport,importSkuFile:(file,targetId)=>openMaterialImport(transport.api,targetId,undefined,{file,format:"sku",onApplied:()=>location.reload()}),allowFinalization:false,preserveRoute:true,messagePrefix:"【隔离测试已保存】",query:new URLSearchParams({id}).toString(),onReady:controller=>{
  if(!host.isConnected){controller.dispose();return;}
  active=controller;currentSubject=null;currentAdapter=null;activeReadOnly=true;
  // Same mature component; server also refuses final confirmation and ERP writes.
 }});
}
