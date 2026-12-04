import { HOME_REGISTRY } from './home-registry.js';
import { aioneApi } from '../services/aione-api-client.js';

let fullHomeNavigation = false;
export function selectionRouteAllowed(route) {
  return fullHomeNavigation && Object.hasOwn(HOME_REGISTRY, route);
}
export function selectionWorkspaceEnabled() {
  return (
    window.AIONE_SELECTION_PREVIEW === true ||
    window.AIONE_SELECTION_WORKSPACE_ENABLED === true
  );
}
export async function configureSelectionNavigation() {
  if (!selectionWorkspaceEnabled()) return;
  window.AIONE_MANAGE_INVITATIONS=false;
  try {window.AIONE_MANAGE_INVITATIONS=(await aioneApi('/api/v1/employee-invitations/capabilities',{signal:AbortSignal.timeout(8000)})).manageInvitations===true;}catch{}
  // Reuse ERP-derived grants. This controls navigation only, never API authorization.
  fullHomeNavigation = false;
  const allowed = new Set([
    "work",
    "calendar",
    "talent-home",
    "ai-home",
    "ai-office",
    "product-home",
    "notifications",
    "settings",
    "company",
  ]);
  document.querySelectorAll("[data-header-route]").forEach(el => { el.hidden = !allowed.has(el.dataset.headerRoute); });
  try {
    const data = await aioneApi('/api/v1/selection-workspace/pool/bootstrap', {signal:AbortSignal.timeout(8000)});
    fullHomeNavigation = data.permissions?.manage === true;
  } catch { /* Keep the existing restricted navigation when grants are unavailable. */ }
  if (fullHomeNavigation) Object.keys(HOME_REGISTRY).forEach(route => allowed.add(route));
  document.querySelectorAll("[data-header-route]").forEach((el) => {
    el.hidden = !allowed.has(el.dataset.headerRoute);
  });
  document
    .querySelectorAll('[data-header-route="work"]')
    .forEach((el) => (el.href = "#/work"));
}
