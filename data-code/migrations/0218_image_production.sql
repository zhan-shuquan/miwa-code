BEGIN;
-- References existing ERP Item or selection identity; never a new product/SKU master.
-- Files remain on the ERP host. This is a rebuildable index plus durable human decisions.
CREATE TABLE IF NOT EXISTS image_production_state (
 subject_id text PRIMARY KEY,
 mode text NOT NULL DEFAULT 'unset' CHECK(mode IN ('unset','manual','automatic')),
 version integer NOT NULL DEFAULT 0,
 scan jsonb,
 confirmations jsonb NOT NULL DEFAULT '{}',
 updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS image_production_events (
 id bigserial PRIMARY KEY, subject_id text NOT NULL, actor_id text NOT NULL,
 action text NOT NULL, detail jsonb NOT NULL DEFAULT '{}', created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS image_production_events_subject ON image_production_events(subject_id,id DESC);
CREATE TABLE IF NOT EXISTS image_production_reads (
 id uuid PRIMARY KEY, subject_id text NOT NULL, requested_by text NOT NULL,
 request_key uuid NOT NULL, kind text NOT NULL CHECK(kind IN ('scan','confirm')),
 payload jsonb NOT NULL DEFAULT '{}', status text NOT NULL DEFAULT 'queued' CHECK(status IN ('queued','reading','succeeded','failed')),
 lease_token uuid, lease_until timestamptz, result jsonb,
 created_at timestamptz NOT NULL DEFAULT now(), completed_at timestamptz,
 UNIQUE(requested_by,request_key)
);
CREATE INDEX IF NOT EXISTS image_production_reads_queue ON image_production_reads(status,created_at);
COMMIT;
