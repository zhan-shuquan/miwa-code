import { HOME_REGISTRY } from './home-registry.js';
import { ROUTE_REGISTRY } from './route-registry.js';
import { aioneApi } from '../services/aione-api-client.js';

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
  const query = new URLSearchParams(String(hash).split('?')[1] || '');
  const center = query.get('center');
  if (query.has('product') || (center && center !== 'selection-center')) return null;
  const view = query.get('view');
  if (view === 'discovery') return { view: 'discovery', scope: query.get('scope') || 'all' };
  if (view === 'pool') return { view: 'selection', scope: 'pool', id: '' };
  if (view === 'list') return { view: 'selection', scope: 'all', id: '' };
  if (view === 'entry') return {
    view: 'selection', scope: query.get('scope') || 'all', id: query.get('id') || '',
    create: !query.has('id') && !query.has('scope')
  };
  if (center === 'selection-center' && (!view || view === '1')) return { view: 'selection', scope: 'all', id: '' };
  return null;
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
