// One view of canonical discovery submissions; no second product store.
export function createDiscoverySubmissions(pool, auth) {
  return async function list(token, query = {}) {
    const session = await auth.session(token);
    if (!session) throw Object.assign(Error('请使用本人账号登录'), {status: 401});
    if (Object.keys(query).some(key => key !== 'page') ||
        (query.page !== undefined && !/^[1-9]\d{0,5}$/.test(query.page))) {
      throw Object.assign(Error('查询参数无效'), {status: 400});
    }
    const page = Number(query.page || 1), size = 30;
    const result = await pool.query(`SELECT id, record_id, created_at, body,
      count(*) OVER() AS total FROM discovery_submissions
      WHERE actor=$1 ORDER BY created_at DESC, id DESC LIMIT $2 OFFSET $3`,
      [session.person_id, size, (page - 1) * size]);
    return {
      identity: session.identity, page, pageSize: size,
      total: Number(result.rows[0]?.total || 0),
      items: result.rows.map(row => {
        let body; try { body = typeof row.body === 'string' ? JSON.parse(row.body) : row.body; } catch { body = {}; }
        return {id: row.id, recordId: row.record_id, receivedAt: row.created_at,
          text: String(body?.rawText || ''), url: String(body?.rawUrl || ''), status: 'received'};
      })
    };
  };
}
