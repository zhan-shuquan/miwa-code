import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import vm from 'node:vm';
import { HOME_REGISTRY } from '../js/config/home-registry.js';
import { resolveSidebarContext } from '../js/config/sidebar-registry.js';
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
  assert.equal(HOME_REGISTRY['product-home'].centers.length, 16);
  const business = product.find(item => item.id === 'selection-center').children;
  assert.deepEqual(business.map(item => item.label), ['商品发现', '选品池', '选品录入', '选品一览']);
  for (const item of business) assert(productBusinessRoute('#/' + item.route));
  assert.equal(productBusinessRoute('#/product-home?view=entry&new=1').create, true);
  assert.equal(productBusinessRoute('#/product-home?view=entry&scope=all').create, false);
  assert.equal(productBusinessRoute('#/product-home?view=entry&scope=pool').scope, 'pool');
  assert.equal(productBusinessRoute('#/product-home?view=entry&id=selection%3A123').id, 'selection:123');
  for (const route of ['', '?view=overview', '?view=handbook', '?view=assets', '?center=product-center&view=1', '?center=product-center&view=2', '?center=design-center', '?product=MH0000002']) {
    assert.equal(productBusinessRoute('#/product-home' + route), null, route);
  }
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
console.log('PASS: formal full Shell, 16 product centers, discovery/selection routes, existing product/SKU routes, independent administration capability, legacy redirects');
