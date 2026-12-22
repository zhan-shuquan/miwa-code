-- Disposable read projection/transport ONLY. ERP remains the sole authority.
-- Never attach these bytes to business assets or create artwork/publish jobs.
BEGIN;
CREATE TABLE IF NOT EXISTS erp_product_read_state (
  id boolean PRIMARY KEY DEFAULT true CHECK(id),
  snapshot jsonb,
  received_at timestamptz,
  heartbeat_at timestamptz,
  connection_state text NOT NULL DEFAULT 'unknown'
);
INSERT INTO erp_product_read_state(id) VALUES(true) ON CONFLICT DO NOTHING;
CREATE TABLE IF NOT EXISTS erp_product_read_transport (
  id uuid PRIMARY KEY,
  cache_key text UNIQUE NOT NULL,
  item_code text NOT NULL,
  asset_id text NOT NULL,
  source_hash text NOT NULL,
  requested_by text NOT NULL,
  variant text NOT NULL CHECK(variant IN ('thumbnail','preview','original')),
  status text NOT NULL CHECK(status IN ('queued','reading','ready','failed')),
  lease_token uuid,
  lease_until timestamptz,
  bytes bytea,
  content_type text,
  content_hash text,
  error_code text,
  created_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL DEFAULT now()+interval '10 minutes',
  CHECK(bytes IS NULL OR octet_length(bytes)<=20971520)
);
CREATE INDEX IF NOT EXISTS erp_product_read_transport_expiry ON erp_product_read_transport(expires_at);
COMMIT;
