BEGIN;
-- Delivery receipts only; existing invitation tokens and credentials remain authoritative.
CREATE TABLE IF NOT EXISTS aione_invitation_deliveries (
 request_id TEXT PRIMARY KEY,
 person_id TEXT NOT NULL,
 actor_id TEXT NOT NULL,
 invitation_id TEXT REFERENCES aione_activation_invitations(id),
 email TEXT NOT NULL,
 state TEXT NOT NULL CHECK(state IN ('preparing','sending','sent','failed','unknown')),
 provider_message_id TEXT,
 created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS aione_invitation_delivery_person ON aione_invitation_deliveries(person_id,created_at DESC);
COMMIT;
