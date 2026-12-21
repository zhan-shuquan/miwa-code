import { openMaterialImport } from "./material-import.js";
import { aioneApi } from "../../js/services/aione-api-client.js";
import { initSelectionWorkspace } from "../../js/pages/selection-workspace.js";
import { readSelectionResource } from "../../js/services/selection-load.js";
import { initSelectionPool, renderSelectionLoading } from "../../js/pages/selection-pool.js";
import { mountPersistentMature } from "./mature-bridge.js";
import {loadSelectionRuntime} from '../../js/services/selection-runtime.js';
const formal=location.hostname!=='miwa-office.taild44d46.ts.net';
function transport(base) {
const request = (path, options = {}) =>
  fetch(
    String(path).replace(/^.*\/api\/v1\/selection-workspace/, base),
    {...options,headers:{...options.headers,...(formal?{'x-aione-request':'1'}:{})}},
  );
async function api(path, method = "GET", body, requestOptions = {}) {
  return aioneApi(base + path, {
    ...requestOptions,method,
    headers: { "content-type": "application/json", ...(formal?{"x-aione-request":"1"}:{}) },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  },{baseUrl:'',selectionPrefix:base});
}
return {api,request};
}
export async function mountPersistentSelection(root, id, scope = "mine", options = {}) {
  let runtime;
  const collection=!id&&!options.create;
  if(collection){root.innerHTML='<div data-selection-loading></div>';renderSelectionLoading(root.firstElementChild);}
  try {runtime=formal?await loadSelectionRuntime(p=>readSelectionResource(signal=>aioneApi(p,{signal}, {baseUrl:''}))):null;}
  catch(error){
    const status=collection?root.querySelector('[role=status]'):root;
    status.textContent=error.message+' ';
    const retry=document.createElement('button');retry.textContent='重试';retry.onclick=()=>{retry.disabled=true;void mountPersistentSelection(root,id,scope,options);};status.append(retry);return;
  }
  const {api,request}=transport(runtime?.apiBase||'/__intake/selection-api');
  if(formal){
    root.innerHTML=(runtime.isolated?'<div class="pw-notice"><strong>选品录入 · 候选验收</strong><span>使用本人账号；资料仅保存在独立测试库。正式确认和ERP建档未开放。</span></div>':'')+'<div data-selection-host></div>';
    const host=root.querySelector('[data-selection-host]');
    try{
      const mode=runtime.isolated?await api('/mode'):{isolatedFinalization:runtime.allowFinalization};
      if(runtime.isolated&&mode.isolatedFinalization)root.querySelector('.pw-notice span').textContent='使用本人账号；资料、编号和ERP建档仅在独立验收环境验证，不写生产ERP。';
      if(!id&&!options.create){
        root.classList.remove('pw-mature');
        await initSelectionPool(host,{
          initialScope:scope==='pool'?'pending':scope,allowFinalization:mode.isolatedFinalization===true,
          api:(p,m,b,o)=>api('/pool'+p,m,b,o),
          workspaceApi:(path,options={})=>api(String(path).replace(/^\/api\/v1\/selection-workspace/,''),options.method||'GET',options.body?JSON.parse(options.body):undefined,{signal:options.signal}),
          imageUrl:async(path,options={})=>{const r=await request(path,options);if(!r.ok)throw Error('图片读取失败');return URL.createObjectURL(await r.blob());},
          download:async(path,options={})=>{const r=await request(path);if(!r.ok)throw Error('导出失败');const url=URL.createObjectURL(await r.blob());const a=document.createElement('a');a.href=url;a.download=options.fileName||'selection-pool.xlsx';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);},
        });
        return;
      }
      const draft=options.create===true||new URLSearchParams(location.hash.split('?')[1]).get('new')==='1';
      root.classList.toggle('pw-mature',Boolean(id||draft));
      await initSelectionWorkspace(host,id||draft?'entry':'list',{
        api,fetch:request,query:id?new URLSearchParams({id}).toString():'',allowFinalization:mode.isolatedFinalization===true,
        isolatedList:runtime.isolated,allowCreate:true,allowedListActions:['edit','archive','restore','reject',...(mode.isolatedFinalization?['confirm','submit']:[])],
        onNavigate:(view,target)=>{location.hash='#/product-home?'+new URLSearchParams({view:'entry',scope:view==='pool'?'pool':'all',...(view==='entry'&&!target?{new:'1'}:{}),...(target?{id:target}:{})});}
      });
    }catch(e){host.textContent=e.status===401?'请使用本人AIONE账号登录后重试。':e.message;}
    return;
  }
  root.classList.toggle("pw-mature", Boolean(id));
  root.innerHTML =
    '<div class="pw-notice"><strong>选品 · 真实隔离测试</strong><span>资料真实保存到隔离数据库；正式确认、ERP建档和采购未启用。</span></div><p><a href="/#/product-home?view=discovery&scope=all">返回商品发现</a> · <a href="/#/product-home?view=entry&scope=pool">选品池</a></p><button data-material-import>导入／补充选品资料</button><div data-selection-host></div>';
  const materialImport = root.querySelector("[data-material-import]");
  if (!id && scope === "pool") materialImport.remove();
  else materialImport.onclick=()=>openMaterialImport(api,id||undefined);
  const host = root.querySelector("[data-selection-host]");
  try {
    if (id) await mountPersistentMature(host, id, { api, fetch: request });
    else if (scope !== "pool") await initSelectionWorkspace(host, "list", { api, fetch: request, containerNavigation: true, allowedListActions: ["edit", "archive", "restore"], isolatedList: true, listScope: scope });
    else
      await initSelectionPool(host, {
        initialScope: "pending",
        importMaterials: (id,onApplied) => openMaterialImport(api,id,undefined,{onApplied}),
        api: (p, m, b, o) => api("/pool" + p, m, b, o),
        workspaceApi: (path, options = {}) => api(String(path).replace(/^\/api\/v1\/selection-workspace/, ''), options.method || 'GET', options.body ? JSON.parse(options.body) : undefined,{signal:options.signal}),
        imageUrl: async (path, options = {}) => {
          const r = await request(path, options);
          if (!r.ok) throw Error("图片读取失败");
          return URL.createObjectURL(await r.blob());
        },
        download: async (path, options = {}) => {
          const r = await request(path);
          if (!r.ok) { const data = await r.json(); throw Error(data.error || "导出失败"); }
          const url = URL.createObjectURL(await r.blob());
          const a = document.createElement("a"); a.href = url; a.download = options.fileName || "selection-pool.xlsx";
          document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 1000);
        },
      });
  } catch (e) {
    host.textContent =
      e.status === 401 ? "请先返回商品发现登录，再打开选品池。" : e.message;
  }
}
