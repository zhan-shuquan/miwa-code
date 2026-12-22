import { productBusinessRoute } from '../config/selection-navigation.js';
import { renderPageHeader } from '../components/page-header.js';

// The unified App Shell owns navigation; business pages retain their existing services.
export async function initProductHomeCurrent() {
  const host=document.getElementById('app-main-host');
  if(!host)return false;
  const route=productBusinessRoute(location.hash);
  host.innerHTML='<div class="pw" data-product-business-host></div>';
  const root=host.querySelector('[data-product-business-host]');
  if(route.view==='discovery'){
    const {mountPersistentDiscovery}=await import('../../preview/workspace-v11/intake-client.js');
    const {modal}=await import('../../preview/workspace-v11/dialog.js');
    root.innerHTML='<div class="pw-heading" data-page-primary-header><div><h1>商品发现</h1></div><button class="pw-primary" data-add>＋ 添加</button></div><div data-discovery-content></div>';
    await mountPersistentDiscovery(root,{scope:route.scope,modal});
  }else if(route.view==='images'){
    const {initImageProduction}=await import('./image-production.js');
    await initImageProduction(root);
  }else if(route.view==='products'){
    const {initErpProductCatalog}=await import('./erp-product-catalog.js');
    await initErpProductCatalog(root,{id:route.id});
  }else if(route.view==='unreleased'){
    renderPageHeader(root,{title:route.label,description:'此模块尚未完成正式发布验收。现有实现保留，正式操作暂未开放。'});
  }else{
    const {mountPersistentSelection}=await import('../../preview/workspace-v11/persistent-selection.js');
    await mountPersistentSelection(root,route.id,route.scope,{create:route.create});
  }
  document.querySelectorAll('a[href*="knowledge-home"]').forEach(link=>{
    if(link.href.includes('type=')&&!link.href.includes('focus='))link.href+='&focus=KNOW-AIONE-PRODUCT-DAILY-OPERATIONS';
  });
  if(route.view!=='discovery')window.dispatchEvent(new CustomEvent('aione:page-aside-context',{detail:{state:'hidden'}}));
  return true;
}
