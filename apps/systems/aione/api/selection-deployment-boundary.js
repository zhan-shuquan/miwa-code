// Deployment identity comes from Vercel, never from a caller header or query.
// Preview shares canonical authentication, but must not inherit production's
// selection-mode switch or send selection writes to the production service.
export function previewSelectionBoundary(rawPath, deployment, upstreamStatus) {
  if (deployment !== 'preview') return null;
  let path;
  try { path = decodeURIComponent(rawPath).replace(/\\/g, '/'); }
  catch { return {status:400,body:{error:'invalid_api_path'}}; }
  if (path.split('/').some(part => part === '.' || part === '..')) {
    return {status:400,body:{error:'invalid_api_path'}};
  }
  path = path.replace(/\/+/g, '/');
  if (/^v1\/selection-workspace(?:\/|$)/i.test(path)) {
    return {status:403,body:{error:'preview_production_selection_forbidden'}};
  }
  // Only replace a successful authenticated runtime response. Preserve all
  // upstream authentication/configuration errors; never synthesize a session.
  if (/^v1\/selection-runtime\/?$/i.test(path) && upstreamStatus >= 200 && upstreamStatus < 300) {
    return {status:200,body:{mode:'candidate',apiBase:'/api/v1/selection-candidate',isolated:true}};
  }
  return null;
}
