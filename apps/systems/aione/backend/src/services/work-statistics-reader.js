import { summarizeWork, statisticsRange } from './work-statistics.js';

// Same visibility contract as work-home; no extra roles or HR permissions.
const visible = `(w.id IS NOT NULL AND (
 COALESCE(w.responsible_person_id,w.owner_person_id)=$2 OR w.created_by_person_id=$2
 OR w.assigned_by_person_id=$2 OR w.verifier_person_id=$2
 OR EXISTS(SELECT 1 FROM public.work_item_participants wp WHERE wp.work_item_id=w.id AND wp.person_id=$2 AND wp.left_at IS NULL)
 OR (LOWER(COALESCE(w.metadata->>'visibility',w.metadata->>'visibilityScope','company')) NOT IN ('private','restricted','sensitive') AND LOWER(COALESCE(w.metadata->>'sensitive','false')) <> 'true')))`;
const objectContext = `jsonb_build_object('title',p.title,'selection_workspace',p.selection_workspace) AS object_context`;
const joins = `LEFT JOIN public.work_items w ON w.id=f.work_item_id
 LEFT JOIN public.product_opportunities p ON f.related_object_type='product_opportunity' AND p.id=f.related_object_id`;
const limit = 20000;
export async function readWorkStatistics(pool, personId, viewerId, query={}) {
  if (!viewerId) throw Object.assign(Error('工作统计需要已认证人员身份'),{statusCode:401});
  statisticsRange(query);
  const values=[String(personId),String(viewerId)];
  const queries={
    works:`SELECT w.*, ${objectContext} FROM public.work_items w LEFT JOIN public.product_opportunities p ON w.related_object_type='product_opportunity' AND p.id=w.related_object_id
      WHERE ${visible} AND (COALESCE(w.responsible_person_id,w.owner_person_id)=$1 OR EXISTS(SELECT 1 FROM public.work_evidence e WHERE e.work_item_id=w.id AND e.person_id=$1) OR EXISTS(SELECT 1 FROM public.result_facts r WHERE r.work_item_id=w.id AND r.person_id=$1))`,
    evidence:`SELECT f.*,${objectContext},to_jsonb(w) AS linked_work FROM public.work_evidence f ${joins}
      WHERE f.person_id=$1 AND (${visible} OR (w.id IS NULL AND $1=$2))`,
    results:`SELECT f.*,${objectContext},to_jsonb(w) AS linked_work FROM public.result_facts f ${joins}
      WHERE f.person_id=$1 AND (${visible} OR (w.id IS NULL AND $1=$2))`,
    sessions:`SELECT f.*,to_jsonb(w) AS linked_work,${objectContext} FROM public.work_sessions f LEFT JOIN public.work_items w ON w.id=f.work_item_id
      LEFT JOIN public.product_opportunities p ON w.related_object_type='product_opportunity' AND p.id=w.related_object_id
      WHERE f.person_id=$1 AND (${visible} OR (w.id IS NULL AND $1=$2))`,
    discovery:`SELECT e.*,r.body::jsonb AS object_context FROM public.discovery_events e JOIN public.discovery_records r ON r.id=e.object_id
      WHERE e.actor_person_id=$1 AND $1=$2`
  };
  // One repeatable, read-only snapshot: counts cannot mix before/after versions.
  const client=await pool.connect();
  try {
    await client.query('BEGIN TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY');
    const data={};
    for(const [key,sql] of Object.entries(queries)) {
      const result=await client.query(sql+` LIMIT ${limit+1}`,values);
      if(result.rows.length>limit)throw Object.assign(Error('统计记录超出安全读取上限，未返回不完整结果'),{statusCode:422});
      data[key]=result.rows;
    }
    await client.query('COMMIT');
    return summarizeWork(data,personId,query);
  } catch(error) {await client.query('ROLLBACK');throw error;} finally {client.release();}
}
