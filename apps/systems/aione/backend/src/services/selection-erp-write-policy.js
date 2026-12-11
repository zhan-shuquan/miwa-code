// A release may enable AIONE business use without authorizing ERP mutations.
// Existing queued tasks are retained; pausing never marks them as completed.
export const selectionErpWritesEnabled = (env = process.env) =>
  env.AIONE_SELECTION_ERP_WRITES_ENABLED !== 'false';

export function requireSelectionErpWrites(env = process.env) {
  if (selectionErpWritesEnabled(env)) return;
  throw Object.assign(new Error('正式选品确认及 ERP 建档尚未开放；资料已保留，可继续保存和调研。'), {status:403,statusCode:403});
}

// Optional first-live acceptance boundary. This narrows existing permissions;
// it never grants access and malformed configuration must fail closed.
export function selectionErpPilot(env = process.env) {
  if (!env.AIONE_SELECTION_ERP_PILOT) return null;
  let pilot;
  try { pilot = JSON.parse(env.AIONE_SELECTION_ERP_PILOT); } catch { /* rejected below */ }
  if (!pilot || typeof pilot.personId !== 'string' || !/^\d{5}$/.test(pilot.personId)
      || typeof pilot.selectionId !== 'string' || !pilot.selectionId.trim()
      || Object.keys(pilot).some(key => !['personId','selectionId'].includes(key)))
    throw Object.assign(new Error('ERP 首笔验收配置无效，写入已停止'), {status:503,statusCode:503});
  return pilot;
}

export function selectionErpRecordAllowed(selectionId, actor, env = process.env) {
  if (!selectionErpWritesEnabled(env)) return false;
  const pilot = selectionErpPilot(env);
  return !pilot || (selectionId === pilot.selectionId
    && (actor === pilot.personId || actor === 'system:erp-connector'));
}

export function requireSelectionErpRecord(selectionId, actor, env = process.env) {
  requireSelectionErpWrites(env);
  if (!selectionErpRecordAllowed(selectionId, actor, env))
    throw Object.assign(new Error('ERP 建档正在进行首笔验收，暂未向其他选品开放'), {status:403,statusCode:403});
}
