BEGIN;
ALTER TABLE aione_activation_invitations ALTER COLUMN employee_id DROP NOT NULL;
CREATE TABLE IF NOT EXISTS aione_external_members(person_id TEXT PRIMARY KEY REFERENCES people(id),email TEXT NOT NULL,email_verified BOOLEAN NOT NULL DEFAULT false,active BOOLEAN NOT NULL DEFAULT true);
CREATE UNIQUE INDEX IF NOT EXISTS aione_external_member_email ON aione_external_members(lower(email));
CREATE TABLE IF NOT EXISTS aione_device_pairings(device_hash TEXT PRIMARY KEY,user_hash TEXT UNIQUE NOT NULL,kind TEXT NOT NULL CHECK(kind IN ('iphone','pc')),label TEXT NOT NULL,expires_at TIMESTAMPTZ NOT NULL,last_poll TIMESTAMPTZ,person_id TEXT REFERENCES people(id),auth_epoch BIGINT,consumed_at TIMESTAMPTZ);
CREATE TABLE IF NOT EXISTS aione_device_grants(id TEXT PRIMARY KEY,person_id TEXT NOT NULL REFERENCES people(id),token_hash TEXT UNIQUE NOT NULL,auth_epoch BIGINT NOT NULL,kind TEXT NOT NULL,label TEXT NOT NULL,created_at TIMESTAMPTZ NOT NULL DEFAULT now(),expires_at TIMESTAMPTZ NOT NULL,revoked_at TIMESTAMPTZ);
CREATE INDEX IF NOT EXISTS aione_device_grants_person ON aione_device_grants(person_id);
COMMIT;
