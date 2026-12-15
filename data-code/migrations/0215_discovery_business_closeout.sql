BEGIN;
SELECT pg_advisory_xact_lock(hashtext('discovery-write'));
CREATE TABLE IF NOT EXISTS discovery_number_counters(day_key text PRIMARY KEY CHECK(day_key ~ '^[0-9]{6}$'),last_value integer NOT NULL CHECK(last_value BETWEEN 1 AND 999));
CREATE OR REPLACE FUNCTION allocate_discovery_no(at_time timestamptz) RETURNS text LANGUAGE plpgsql AS $$
DECLARE d text := to_char(at_time AT TIME ZONE 'Asia/Tokyo','YYMMDD'); n integer;
BEGIN
 INSERT INTO discovery_number_counters(day_key,last_value) VALUES(d,1)
 ON CONFLICT(day_key) DO UPDATE SET last_value=discovery_number_counters.last_value+1
 WHERE discovery_number_counters.last_value<999 RETURNING last_value INTO n;
 IF n IS NULL THEN RAISE EXCEPTION '当日商品发现编号已达999条容量，请次日再提交，原编号不会重复使用'; END IF;
 RETURN 'FX'||d||lpad(n::text,3,'0');
END $$;
-- Seed any already-issued valid FX numbers before allocating historical gaps.
INSERT INTO discovery_number_counters(day_key,last_value)
SELECT substring(body::jsonb->>'discoveryNo' from 3 for 6),max(right(body::jsonb->>'discoveryNo',3)::integer)
FROM discovery_records WHERE body::jsonb->>'discoveryNo' ~ '^FX[0-9]{6}(00[1-9]|0[1-9][0-9]|[1-9][0-9]{2})$'
GROUP BY 1 ON CONFLICT(day_key) DO UPDATE SET last_value=greatest(discovery_number_counters.last_value,EXCLUDED.last_value);
DO $$ DECLARE r record; b jsonb; BEGIN
 FOR r IN SELECT id,body FROM discovery_records ORDER BY (body::jsonb->>'createdAt')::timestamptz,id LOOP
  b:=r.body::jsonb;
  IF coalesce(b->>'discoveryNo','') !~ '^FX[0-9]{6}(00[1-9]|0[1-9][0-9]|[1-9][0-9]{2})$' THEN
   IF b->>'discoveryNo' IS NOT NULL THEN b:=b||jsonb_build_object('legacyDiscoveryNo',b->>'discoveryNo'); END IF;
   b:=b||jsonb_build_object('discoveryNo',allocate_discovery_no((b->>'createdAt')::timestamptz));
   UPDATE discovery_records SET body=b::text WHERE id=r.id;
  END IF;
 END LOOP;
END $$;
CREATE UNIQUE INDEX IF NOT EXISTS discovery_number_unique ON discovery_records((body::jsonb->>'discoveryNo'));
CREATE OR REPLACE FUNCTION discovery_number_guard() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE b jsonb:=NEW.body::jsonb; old_no text;
BEGIN
 IF TG_OP='UPDATE' THEN old_no:=OLD.body::jsonb->>'discoveryNo';
 ELSE SELECT body::jsonb->>'discoveryNo' INTO old_no FROM discovery_records WHERE id=NEW.id; END IF;
 IF old_no IS NOT NULL THEN b:=b||jsonb_build_object('discoveryNo',old_no);
 ELSIF TG_OP='INSERT' THEN b:=b||jsonb_build_object('discoveryNo',allocate_discovery_no((b->>'createdAt')::timestamptz)); END IF;
 NEW.body:=b::text; RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS discovery_number_guard_trigger ON discovery_records;
CREATE TRIGGER discovery_number_guard_trigger BEFORE INSERT OR UPDATE ON discovery_records FOR EACH ROW EXECUTE FUNCTION discovery_number_guard();
-- Many genuine discoveries can contribute to one canonical procurement selection.
ALTER TABLE discovery_selection_links DROP CONSTRAINT IF EXISTS discovery_selection_links_purchase_key_key;
CREATE INDEX IF NOT EXISTS discovery_selection_purchase_key ON discovery_selection_links(purchase_key);
-- Old manual library confirmations remain historical evidence, not proof of intake.
UPDATE discovery_records SET body=(body::jsonb||jsonb_build_object('legacyLibraryCompletion',body::jsonb->'libraryCompletion','libraryCompletion',null,'state','pending'))::text
WHERE body::jsonb->'libraryCompletion' IS NOT NULL AND body::jsonb->'libraryCompletion'<>'null'::jsonb
AND NOT EXISTS(SELECT 1 FROM discovery_selection_links l JOIN product_opportunities p ON p.id=l.selection_id WHERE l.record_id=discovery_records.id);
COMMIT;
