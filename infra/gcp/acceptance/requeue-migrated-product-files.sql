-- One-time candidate-host migration. Never run on the production database.
-- Reuses the existing immutable job and original connector save service.
BEGIN;
SET LOCAL statement_timeout = '30s';
SET LOCAL lock_timeout = '5s';
DO $migration$
DECLARE j record; p record;
BEGIN
  IF current_database() <> 'aione_selection_candidate' OR current_user <> 'aione_selection_candidate' THEN
    RAISE EXCEPTION 'Dedicated acceptance database and role required';
  END IF;
  SELECT * INTO STRICT j FROM selection_erp_commands
    WHERE id='67343b93-ff8f-431e-bf4f-b6c9e648df1d' FOR UPDATE;
  SELECT * INTO STRICT p FROM product_opportunities WHERE id=j.selection_id FOR UPDATE;
  IF j.kind<>'product_files' OR j.status<>'succeeded'
    OR p.selection_no<>'zsq261210002'
    OR left(COALESCE(j.result->>'folder',''),3)<>'C:\'
    OR p.selection_workspace->>'status'<>'submitted'
    OR p.selection_workspace->>'status' IS DISTINCT FROM j.payload->>'status'
    OR p.selection_workspace->'data' IS DISTINCT FROM j.payload->'data'
    OR p.owner_person_id IS DISTINCT FROM j.payload->>'owner'
    OR COALESCE(p.selection_workspace->'erpResult'->'skus','[]'::jsonb)
       IS DISTINCT FROM COALESCE(j.payload->'erpSkus','[]'::jsonb)
    OR EXISTS(SELECT 1 FROM selection_erp_commands n WHERE n.selection_id=j.selection_id
      AND n.kind='product_files' AND (n.created_at>j.created_at OR(n.created_at=j.created_at AND n.id>j.id))) THEN
    RAISE EXCEPTION 'Migration precondition changed; no job requeued';
  END IF;
  IF (SELECT count(*) FROM selection_workspace_assets WHERE selection_id=p.id)
      <> jsonb_array_length(j.payload->'assets')
    OR EXISTS(SELECT 1 FROM jsonb_array_elements(j.payload->'assets') a
      WHERE NOT EXISTS(SELECT 1 FROM selection_workspace_assets b
        WHERE b.selection_id=p.id AND b.id::text=a->>'id' AND b.sha256=a->>'sha256')) THEN
    RAISE EXCEPTION 'Candidate attachment identity changed';
  END IF;
  INSERT INTO selection_workspace_events(selection_id,actor_id,action,version,detail)
    VALUES(p.id,'system:acceptance-migration','candidate-host-file-migration',p.record_version,
      jsonb_build_object('jobId',j.id,'previousResult',j.result,
        'previousFileSync',p.selection_workspace->'fileSync',
        'reason','Regenerate existing isolated candidate files on persistent cloud host; preserve source bytes and business identity'));
  UPDATE selection_erp_commands SET status='queued',lease_until=NULL,lease_token=NULL,updated_at=now() WHERE id=j.id;
  UPDATE product_opportunities SET selection_workspace=jsonb_set(
    selection_workspace #- '{fileSync,cloudStatus}','{fileSync,status}','"queued"'::jsonb) WHERE id=p.id;
END
$migration$;
COMMIT;
