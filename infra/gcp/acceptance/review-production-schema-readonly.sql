-- Read-only preflight. Run with an already authorized identity; grants no access.
-- Output aggregates/schema only. Never include credentials, emails or file bytes.
BEGIN TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY;
SET LOCAL statement_timeout = '30s';
SET LOCAL lock_timeout = '3s';
SELECT current_database() AS database_name, current_user AS database_role,
       current_setting('transaction_read_only') AS read_only;
SELECT version, description, applied_at
FROM public.schema_migrations WHERE version IN ('0210','0214') ORDER BY version;
SELECT table_name,column_name,data_type,is_nullable
FROM information_schema.columns
WHERE table_schema='public' AND table_name IN
 ('discovery_records','discovery_source_keys','discovery_submissions',
  'discovery_selection_links','aione_device_pairings','aione_device_grants',
  'aione_external_members','aione_activation_invitations')
ORDER BY table_name,ordinal_position;
SELECT COUNT(*) AS selection_total,
       COUNT(*) FILTER(WHERE archived_at IS NULL) AS active,
       COUNT(*) FILTER(WHERE archived_at IS NOT NULL) AS archived,
       COUNT(*) FILTER(WHERE owner_person_id IS NULL) AS missing_owner,
       COUNT(*) FILTER(WHERE created_by_person_id IS NULL) AS missing_selector,
       COUNT(*) FILTER(WHERE selection_no IS NULL OR selection_no='') AS missing_number
FROM public.product_opportunities WHERE selection_workspace IS NOT NULL;
SELECT COUNT(*) AS duplicate_number_groups FROM (
 SELECT selection_no FROM public.product_opportunities
 WHERE selection_workspace IS NOT NULL AND selection_no IS NOT NULL AND selection_no<>''
 GROUP BY selection_no HAVING COUNT(*)>1
) duplicates;
SELECT COUNT(*) AS owner_orphans FROM public.product_opportunities o
LEFT JOIN public.people p ON p.id=o.owner_person_id
WHERE o.selection_workspace IS NOT NULL AND o.owner_person_id IS NOT NULL AND p.id IS NULL;
SELECT COUNT(*) AS selector_orphans FROM public.product_opportunities o
LEFT JOIN public.people p ON p.id=o.created_by_person_id
WHERE o.selection_workspace IS NOT NULL AND o.created_by_person_id IS NOT NULL AND p.id IS NULL;
SELECT COUNT(*) AS discovery_records FROM public.discovery_records;
SELECT COUNT(*) AS discovery_submissions FROM public.discovery_submissions;
SELECT COUNT(*) AS broken_discovery_selection_links
FROM public.discovery_selection_links l
LEFT JOIN public.discovery_records d ON d.id=l.record_id
LEFT JOIN public.product_opportunities p ON p.id=l.selection_id
WHERE d.id IS NULL OR p.id IS NULL;
ROLLBACK;
