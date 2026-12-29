import { HOME_REGISTRY } from './home-registry.js';
import { ROUTE_REGISTRY } from './route-registry.js';
import { aioneApi } from '../services/aione-api-client.js';
import { PRODUCT_WORKSPACE_NAVIGATION } from './product-workspace-navigation.js';

// Platform routes are shared by all employees. Business APIs retain authorization.
export function selectionRouteAllowed(route) {
  // No shared work-management capability exists yet; do not expose batch dispatch.
  if (route === "work-batch") return false;
  const visited = new Set();
  while (route && !visited.has(route)) {
    if (Object.hasOwn(HOME_REGISTRY, route)) return true;
    visited.add(route);
    route = ROUTE_REGISTRY[route]?.parent;
  }
  return false;
}
export function selectionWorkspaceEnabled() {
  return window.AIONE_SELECTION_PREVIEW === true || window.AIONE_SELECTION_WORKSPACE_ENABLED === true;
}
// Selection is a business scope inside the platform, not a replacement App Shell.
export function productBusinessRoute(hash) {
  const query=new URLSearchParams(String(hash).split('?')[1]||'');
  const center=query.get('center');
  const legacyCenters={'selection-center':'entry','product-center':'products','design-center':'images','publish-center':'listing','operations-center':'operations','profit-center':'entry','sampling-center':'entry'};
  const view=legacyCenters[center]||query.get('view')||'discovery';
  if(view==='products')return {view:'products',id:query.get('id')||'',scope:center==='product-center'&&query.get('view')==='2'?'sku':query.get('scope')||'all',create:query.get('new')==='1'};
  if(view==='pool')return {view:'selection',scope:query.get('scope')||'pool',id:''};
  if(view==='list')return {view:'selection',scope:query.get('scope')||'all',id:''};
  if(view==='entry')return {view:'selection',scope:query.get('scope')||'mine',id:query.get('id')||'',create:!query.has('id')&&query.get('new')==='1'};
  if(view==='images'||view==='artwork')return {view:'images',id:query.get('item')||query.get('id')||'',scope:query.get('scope')||'manual'};
  if(['video','listing','operations'].includes(view))return {view:'unreleased',label:PRODUCT_WORKSPACE_NAVIGATION.find(item=>item.view===view).label};
  // Superseded overview/handbook and unknown old center bookmarks cannot render a second product home.
  return {view:'discovery',scope:query.get('scope')||'channels'};
}
export async function configureSelectionNavigation() {
  if (!selectionWorkspaceEnabled()) return;
  const allowed = new Set([...Object.keys(HOME_REGISTRY), 'calendar', 'ai-office', 'notifications', 'settings']);
  document.querySelectorAll('[data-header-route]').forEach(el => {
    el.hidden = !allowed.has(el.dataset.headerRoute);
    if (el.dataset.headerRoute === 'work') el.href = '#/work';
  });
  // Only the invitation operation depends on its ERP-derived capability.
  window.AIONE_MANAGE_INVITATIONS = false;
  try {
    window.AIONE_MANAGE_INVITATIONS = (await aioneApi('/api/v1/employee-invitations/capabilities', {
      signal: AbortSignal.timeout(8000)
    })).manageInvitations === true;
  } catch { /* Fail closed for administration; never hide platform homes. */ }
}
