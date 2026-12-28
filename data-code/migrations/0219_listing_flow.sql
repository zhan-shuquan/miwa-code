-- AIONE entry to the existing ERP AutoDesign and Rakuten listing programs.
-- ERP remains the only authority: state is a disposable projection, commands are the
-- durable audit of what a named employee asked ERP to do, images are a short-lived cache.
BEGIN;
CREATE TABLE IF NOT EXISTS public.listing_flow_state (
  selection_id text PRIMARY KEY REFERENCES public.product_opportunities(id) ON DELETE CASCADE,
  item_code text NOT NULL,
  state jsonb,
  received_at timestamptz,
  poll_after timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS listing_flow_state_poll ON public.listing_flow_state(poll_after);
CREATE TABLE IF NOT EXISTS public.listing_flow_commands (
  id uuid PRIMARY KEY,
  selection_id text NOT NULL REFERENCES public.product_opportunities(id) ON DELETE CASCADE,
  item_code text NOT NULL,
  request_key text NOT NULL,
  kind text NOT NULL,
  payload jsonb NOT NULL DEFAULT '{}'::jsonb,
  file_name text,
  file_bytes bytea CHECK(file_bytes IS NULL OR octet_length(file_bytes)<=20971520),
  -- unknown: ERP may have accepted it. It is never sent again; ERP state decides.
  status text NOT NULL DEFAULT 'queued' CHECK(status IN ('queued','processing','succeeded','failed','unknown')),
  actor_id text NOT NULL,
  lease_token uuid,
  lease_until timestamptz,
  result jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE(actor_id,request_key)
);
CREATE INDEX IF NOT EXISTS listing_flow_commands_open ON public.listing_flow_commands(status,created_at);
CREATE INDEX IF NOT EXISTS listing_flow_commands_selection ON public.listing_flow_commands(selection_id,created_at DESC);
CREATE TABLE IF NOT EXISTS public.listing_flow_images (
  id uuid PRIMARY KEY,
  item_code text NOT NULL,
  asset_id text NOT NULL,
  sha256 text NOT NULL,
  status text NOT NULL DEFAULT 'queued' CHECK(status IN ('queued','reading','ready','failed')),
  lease_token uuid,
  lease_until timestamptz,
  bytes bytea CHECK(bytes IS NULL OR octet_length(bytes)<=2097152),
  expires_at timestamptz NOT NULL DEFAULT now()+interval '12 hours',
  UNIQUE(item_code,asset_id,sha256)
);
-- Facts employees add for the page (size, material, contents...). They become part of the
-- product description in ERP through the normal copy command; ERP stays the authority.
CREATE TABLE IF NOT EXISTS public.listing_flow_facts (
  selection_id text PRIMARY KEY REFERENCES public.product_opportunities(id) ON DELETE CASCADE,
  rows jsonb NOT NULL DEFAULT '[]'::jsonb,
  version integer NOT NULL DEFAULT 1,
  updated_by text NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);
COMMIT;
