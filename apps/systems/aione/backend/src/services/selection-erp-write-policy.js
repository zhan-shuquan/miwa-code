// A release may enable AIONE business use without authorizing ERP mutations.
// Existing queued tasks are retained; pausing never marks them as completed.
export const selectionErpWritesEnabled = (env = process.env) =>
  env.AIONE_SELECTION_ERP_WRITES_ENABLED !== 'false';

export function requireSelectionErpWrites(env = process.env) {
  if (selectionErpWritesEnabled(env)) return;
  const error = new Error('正式选品确认及 ERP 建档尚未开放；资料已保留，可继续保存和调研。');
  error.status = 403;
  error.statusCode = 403;
  throw error;
}
