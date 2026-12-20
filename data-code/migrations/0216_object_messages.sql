BEGIN;
-- Shared object conversation, not a second business object or task model.
CREATE TABLE IF NOT EXISTS public.object_messages (
 id text PRIMARY KEY,
 object_type text NOT NULL,
 object_id text NOT NULL,
 person_id text NOT NULL,
 kind text NOT NULL CHECK(kind IN ('comment','share')),
 body text NOT NULL CHECK(length(body)<=4000),
 parent_id text REFERENCES public.object_messages(id),
 recipients text[] NOT NULL DEFAULT '{}',
 created_at timestamptz NOT NULL DEFAULT now(),
 CHECK(length(trim(object_type))>0 AND length(trim(object_id))>0)
);
CREATE INDEX IF NOT EXISTS object_messages_object ON public.object_messages(object_type,object_id,created_at,id);
CREATE INDEX IF NOT EXISTS object_messages_recipients ON public.object_messages USING gin(recipients);
COMMIT;
