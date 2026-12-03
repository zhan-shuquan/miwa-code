BEGIN;
-- Invitations only: identity and credentials remain in the existing tables.
CREATE TABLE IF NOT EXISTS aione_activation_invitations (
  id TEXT PRIMARY KEY,
  request_id TEXT NOT NULL UNIQUE,
  person_id TEXT NOT NULL REFERENCES people(id) ON DELETE RESTRICT,
  employee_id TEXT NOT NULL,
  email TEXT NOT NULL,
  token_hash TEXT NOT NULL UNIQUE,
  auth_epoch BIGINT NOT NULL,
  authorized_by TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  expires_at TIMESTAMPTZ NOT NULL,
  used_at TIMESTAMPTZ,
  revoked_at TIMESTAMPTZ
);
CREATE UNIQUE INDEX IF NOT EXISTS aione_activation_one_pending
  ON aione_activation_invitations(person_id) WHERE used_at IS NULL AND revoked_at IS NULL;
COMMIT;
