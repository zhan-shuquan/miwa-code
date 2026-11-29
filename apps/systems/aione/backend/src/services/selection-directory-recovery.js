// Only directory configuration failures are recoverable by a directory repair.
const errors = ['请管理员配置该正式货号前缀的商品目录','已配置员工商品目录不存在或路径异常','商品资料目录不存在或路径异常，请管理员检查本地目录','商品资料目录当前不可读取，请管理员检查；系统不会修改权限'];
export async function recoverDirectoryFiles(c, prefixes) {
  if (!Array.isArray(prefixes) || !prefixes.length || prefixes.length > 500) return [];
  const safe = prefixes.filter(p => typeof p === 'string' && /^[A-Za-z][A-Za-z0-9_-]{0,31}$/.test(p));
  const candidates = (await c.query(`SELECT j.*, p.selection_workspace AS current_workspace FROM selection_erp_commands j
    JOIN product_opportunities p ON p.id=j.selection_id
    WHERE j.kind='product_files' AND j.status='failed' AND j.result->>'message'=ANY($1::text[])
      AND EXISTS (SELECT 1 FROM unnest($2::text[]) AS configured(prefix)
        WHERE lower(left(j.payload->'data'->>'item_code',length(prefix)))=lower(prefix)
        AND substring(j.payload->'data'->>'item_code' FROM length(prefix)+1) ~ '^[0-9]+$')
      AND p.selection_workspace->>'status'=j.payload->>'status'
      AND p.selection_workspace->>'status' IN ('confirmed','submitted')
      AND p.selection_workspace->'data'=j.payload->'data'
      AND p.owner_person_id IS NOT DISTINCT FROM j.payload->>'owner'
      AND COALESCE(p.selection_workspace->'erpResult'->'skus','[]'::jsonb)=COALESCE(j.payload->'erpSkus','[]'::jsonb)
      AND NOT EXISTS(SELECT 1 FROM selection_erp_commands newer WHERE newer.selection_id=j.selection_id AND newer.kind='product_files'
        AND (newer.created_at>j.created_at OR (newer.created_at=j.created_at AND newer.id>j.id)))
    ORDER BY j.created_at FOR UPDATE OF j,p SKIP LOCKED LIMIT 20`,[errors,safe])).rows;
  const recovered=[];
  for (const job of candidates) {
    const code=job.payload.data.item_code;
    const matching=safe.filter(p=>code.toLowerCase().startsWith(p.toLowerCase()) && /^\d+$/.test(code.slice(p.length)));
    if(matching.length!==1)continue;
    const assets=(await c.query('SELECT id,sha256 FROM selection_workspace_assets WHERE selection_id=$1',[job.selection_id])).rows;
    const currentAssets=assets.filter(a=>!(job.current_workspace.researchAssetIds || []).includes(a.id));
    if(currentAssets.length!==job.payload.assets.length)continue;
    if(!job.payload.assets.every(a=>currentAssets.some(b=>b.id===a.id && b.sha256===a.sha256)
      && ((a.role==='auxiliary') === (job.current_workspace.auxiliaryAssetIds || []).includes(a.id))))continue;
    // Preserve original outcome in an audit event before requeueing the same job.
    await c.query(`INSERT INTO selection_workspace_events(selection_id,actor_id,action,version,detail)
      SELECT id,'system:erp-connector','product-directory-recovery',record_version,$2 FROM product_opportunities WHERE id=$1`,
      [job.selection_id,JSON.stringify({jobId:job.id,previousResult:job.result,reason:'ERP directory preflight passed'})]);
    await c.query("UPDATE selection_erp_commands SET status='queued',lease_until=NULL,lease_token=NULL,updated_at=now() WHERE id=$1 AND status='failed'",[job.id]);
    recovered.push(job.id);
  }
  return recovered;
}
