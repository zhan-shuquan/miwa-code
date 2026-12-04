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
