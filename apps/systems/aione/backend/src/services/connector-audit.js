// Connector-authenticated recovery inspection. Never claims or changes jobs.
export async function connectorAudit(pool) {
  const c = await pool.connect();
  try {
    await c.query('BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY');
    const config = (await c.query("SELECT key,value FROM selection_workspace_config WHERE key IN ('connection','erp','connector-health')")).rows;
    const values = Object.fromEntries(config.map(r => [r.key, r.value]));
    const queues = {};
    for (const [name, table] of [['commands','selection_erp_commands'], ['jobs','selection_erp_jobs']]) {
      const counts = (await c.query(`SELECT status,count(*)::int AS count FROM ${table} GROUP BY status`)).rows;
      const rows = (await c.query(`SELECT j.*,p.selection_no,p.selection_workspace->'data'->>'item_code' AS item_code,
        p.selection_workspace->>'status' AS selection_status
        FROM ${table} j LEFT JOIN product_opportunities p ON p.id=j.selection_id
        ORDER BY CASE WHEN j.status IN ('queued','processing') THEN 0 ELSE 1 END,j.updated_at DESC,j.id LIMIT 1000`)).rows;
      // Lease tokens authorize result writes; recovery inspection does not need them.
      for (const row of rows) delete row.lease_token;
      queues[name] = {counts, rows, truncated: counts.reduce((n,r)=>n+r.count,0)>rows.length};
    }
    const erp = values.erp || {};
    await c.query('COMMIT');
    return {checkedAt:new Date().toISOString(), connection:values.connection || null,
      health:values['connector-health'] || null,
      snapshot:{version:erp.version || null,capturedAt:erp.capturedAt || null,receivedAt:erp.receivedAt || null},queues};
  } catch (error) {
    await c.query('ROLLBACK');
    throw error;
  } finally { c.release(); }
}
