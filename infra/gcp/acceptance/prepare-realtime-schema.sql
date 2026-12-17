-- Explicit approval required. Run using the existing authorized database owner.
-- This file cannot run against a production database; no business records read.
BEGIN;
DO $$ BEGIN
 IF current_database()<>'aione_selection_candidate' THEN RAISE EXCEPTION 'Independent acceptance database only'; END IF;
 IF NOT EXISTS(SELECT 1 FROM pg_roles WHERE rolname='aione_selection_candidate') THEN RAISE EXCEPTION 'Existing acceptance role required'; END IF;
END $$;
CREATE SCHEMA IF NOT EXISTS test_realtime_pr262;
REVOKE ALL ON SCHEMA test_realtime_pr262 FROM PUBLIC;
GRANT USAGE,CREATE ON SCHEMA test_realtime_pr262 TO aione_selection_candidate;
COMMIT;
SELECT current_database() AS database,nspname AS schema,
 has_schema_privilege('aione_selection_candidate',oid,'USAGE') AS can_use,
 has_schema_privilege('aione_selection_candidate',oid,'CREATE') AS can_create
FROM pg_namespace WHERE nspname='test_realtime_pr262';
