import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import vm from 'node:vm';
import { HOME_REGISTRY } from '../js/config/home-registry.js';
import { resolveSidebarContext } from '../js/config/sidebar-registry.js';
import { PRODUCT_WORKSPACE_SIDEBAR } from '../js/config/product-workspace-navigation.js';
import { productBusinessRoute } from '../js/config/selection-navigation.js';

globalThis.window = { AIONE_SELECTION_WORKSPACE_ENABLED: true, AIONE_EMPLOYEE_AUTH_ENABLED: true };
for (const preview of [false, true]) {
  window.AIONE_SELECTION_PREVIEW = preview;
  for (const home of Object.values(HOME_REGISTRY)) {
    const root = Object.keys(HOME_REGISTRY).find(key => HOME_REGISTRY[key] === home);
    if (['work', 'company', 'business-home'].includes(root)) continue;
    const items = resolveSidebarContext(root).items;
    for (const center of home.centers) assert(items.some(item => item.id === center.id), `${root}: missing ${center.id}`);
  }
  const product = resolveSidebarContext('product-home').items;
  assert.deepEqual(product, PRODUCT_WORKSPACE_SIDEBAR);
  assert.deepEqual(product.map(item=>item.label),['商品发现','选品与录入','图片制作','视频制作','商品上架','商品运营','商品一览']);
  assert(product.every(item=>item.children.length===0));
  for (const item of [...product,...product[0].children])assert(productBusinessRoute('#/'+item.route));
  assert.equal(productBusinessRoute('#/product-home?view=entry&new=1').create,true);
  assert.equal(productBusinessRoute('#/product-home?view=entry').create,false);
  assert.equal(productBusinessRoute('#/product-home?view=entry').scope,'mine');
  assert.equal(productBusinessRoute('#/product-home?view=entry&scope=pool').scope,'pool');
  assert.equal(productBusinessRoute('#/product-home?view=entry&id=selection%3A123').id,'selection:123');
  assert.equal(productBusinessRoute('#/product-home?center=product-center&view=2').scope,'sku');
  for(const view of ['video','listing','operations'])assert.equal(productBusinessRoute('#/product-home?view='+view).view,'unreleased');
  for(const view of ['images','artwork']){
    const imageRoute=productBusinessRoute('#/product-home?view='+view+'&scope=finished&item=ERP-1');
    assert.equal(imageRoute.view,'images');assert.equal(imageRoute.scope,'finished');assert.equal(imageRoute.id,'ERP-1');
  }
  for(const suffix of ['', '?view=overview','?view=handbook','?view=assets'])assert.equal(productBusinessRoute('#/product-home'+suffix).view,'discovery');
  window.AIONE_MANAGE_INVITATIONS = false;
  assert(!resolveSidebarContext('talent-home').items.some(item => item.route.includes('account-invitations')));
  window.AIONE_MANAGE_INVITATIONS = true;
  assert(resolveSidebarContext('talent-home').items.some(item => item.route.includes('account-invitations')));
  assert(resolveSidebarContext('settings').items.some(item => item.route.includes('selection-sync')));
}
const legacy = await readFile(new URL('../preview/workspace-v11/index.html', import.meta.url), 'utf8');
const bootstrap = legacy.match(/<script type="module">([\s\S]*?)<\/script>/)[1];
for (const hash of ['', '#/product-home?view=entry&id=selection%3A123', '#/product-home?view=discovery&scope=mine']) {
  let target;
  await vm.runInNewContext(`(async()=>{${bootstrap}})()`, {location: {hostname:'aione.miwa-happyhouse.com',search:'?source=bookmark',hash,replace(value){target=value;}}});
  assert.equal(target, '/index.html?source=bookmark' + (hash || '#/product-home?view=discovery'));
}
console.log('PASS: formal full Shell, current lifecycle navigation, discovery/selection routes, existing product/SKU routes, independent administration capability, legacy redirects');

const productPage=await readFile(new URL('../js/pages/product-home-current.js',import.meta.url),'utf8');
for(const retired of ['2026-09-08','MH0000002','renderRoot','PAGE_TYPE_RENDERERS','SEL-20260907'])assert(!productPage.includes(retired),'retired runtime: '+retired);
assert(!productPage.includes('workspace-v11/app.js'),'must not load demo application');
const registry=await readFile(new URL('../js/config/sidebar-registry.js',import.meta.url),'utf8');
assert(!registry.includes("'product-home':[["),'no second sidebar override');
