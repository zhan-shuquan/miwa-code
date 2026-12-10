-- Candidate-only recovery after the original numbering service restored zsq021.
-- Keep the original payload and all normal ERP parameter/source/SKU checks.
BEGIN;
SET LOCAL statement_timeout='30s';
SET LOCAL lock_timeout='5s';
DO $migration$
DECLARE j record; p record;
BEGIN
  IF current_database()<>'aione_selection_candidate' OR current_user<>'aione_selection_candidate' THEN
    RAISE EXCEPTION 'Dedicated acceptance database and role required';
  END IF;
  SELECT * INTO STRICT j FROM selection_erp_jobs WHERE id='62550c89-f38e-48a9-aca9-7385b68d63ba' FOR UPDATE;
  SELECT * INTO STRICT p FROM product_opportunities WHERE id=j.selection_id FOR UPDATE;
  IF j.status<>'succeeded' OR p.selection_no<>'zsq261210002'
    OR p.selection_workspace->>'status'<>'submitted'
    OR p.selection_workspace->'data' IS DISTINCT FROM j.payload->'data'
    OR p.owner_person_id IS DISTINCT FROM j.payload->>'owner'
    OR j.payload->'data'->>'item_code'<>'zsq021'
    OR j.payload->>'testOnly' IS DISTINCT FROM 'false'
    OR j.payload->>'allowPublish' IS DISTINCT FROM 'false'
    OR j.payload->>'allowPaidAI' IS DISTINCT FROM 'false'
    OR j.payload->>'allowEmail' IS DISTINCT FROM 'false'
    OR EXISTS(SELECT 1 FROM selection_erp_jobs n WHERE n.selection_id=j.selection_id AND n.selection_version>j.selection_version)
    OR EXISTS(SELECT 1 FROM jsonb_array_elements(j.payload->'assets') a WHERE NOT EXISTS(
      SELECT 1 FROM selection_workspace_assets b WHERE b.selection_id=p.id AND b.id::text=a->>'id' AND b.sha256=a->>'sha256')) THEN
    RAISE EXCEPTION 'Original isolated intake no longer matches; no replay';
  END IF;
  INSERT INTO selection_workspace_events(selection_id,actor_id,action,version,detail)
    VALUES(p.id,'system:acceptance-migration','candidate-host-erp-migration',p.record_version,
      jsonb_build_object('jobId',j.id,'previousResult',j.result,'reason','Restore original isolated fixture via original native ERP intake; no production target'));
  UPDATE selection_erp_jobs SET status='queued',lease_token=NULL,lease_until=NULL,updated_at=now() WHERE id=j.id;
END
$migration$;
COMMIT;
