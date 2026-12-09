BEGIN;
-- Discovery is a source/evidence object, not a second selection or ERP catalog.
CREATE TABLE IF NOT EXISTS discovery_records(id TEXT PRIMARY KEY,body TEXT NOT NULL CHECK(jsonb_typeof(body::jsonb)='object'));
CREATE TABLE IF NOT EXISTS discovery_source_keys(key TEXT PRIMARY KEY,record_id TEXT NOT NULL REFERENCES discovery_records(id));
CREATE TABLE IF NOT EXISTS discovery_submissions(id TEXT PRIMARY KEY,record_id TEXT NOT NULL REFERENCES discovery_records(id),actor TEXT NOT NULL,created_at TEXT NOT NULL,body TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS discovery_files(id TEXT PRIMARY KEY,mime TEXT NOT NULL,bytes BYTEA NOT NULL);
CREATE TABLE IF NOT EXISTS discovery_record_files(record_id TEXT NOT NULL REFERENCES discovery_records(id),file_id TEXT NOT NULL REFERENCES discovery_files(id),PRIMARY KEY(record_id,file_id));
CREATE TABLE IF NOT EXISTS discovery_events(id TEXT PRIMARY KEY,object_id TEXT NOT NULL,actor_person_id TEXT NOT NULL,event_type TEXT NOT NULL,created_at TEXT NOT NULL,payload TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS discovery_requests(actor TEXT NOT NULL,key TEXT NOT NULL,digest TEXT NOT NULL,response TEXT NOT NULL,PRIMARY KEY(actor,key));
-- Existing limited-use private-preview credentials, not a production employee registry.
CREATE TABLE IF NOT EXISTS discovery_credentials(hash TEXT PRIMARY KEY,person_id TEXT NOT NULL,display_name TEXT NOT NULL,role TEXT NOT NULL,purpose TEXT NOT NULL,expires_at TEXT NOT NULL,revoked INTEGER NOT NULL DEFAULT 0,parent TEXT);
CREATE TABLE IF NOT EXISTS discovery_merges(id TEXT PRIMARY KEY,source TEXT NOT NULL REFERENCES discovery_records(id),target TEXT NOT NULL REFERENCES discovery_records(id),undone INTEGER NOT NULL DEFAULT 0);
CREATE TABLE IF NOT EXISTS discovery_selection_links(record_id TEXT PRIMARY KEY REFERENCES discovery_records(id),selection_id TEXT NOT NULL REFERENCES product_opportunities(id),purchase_key TEXT NOT NULL UNIQUE,created_at TIMESTAMPTZ NOT NULL DEFAULT now());
CREATE INDEX IF NOT EXISTS discovery_submissions_record ON discovery_submissions(record_id);
CREATE INDEX IF NOT EXISTS discovery_events_object ON discovery_events(object_id,created_at);
COMMIT;
