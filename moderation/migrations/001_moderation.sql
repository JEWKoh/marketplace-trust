-- Moderation tables (SPEC.md section 7.6). The role's search_path is the moderation schema, so nothing here names a schema.
-- No foreign key to another service: source_id is a copy of the owner's id and text_copy is a copy of the text.
CREATE TABLE queue_items (
  id uuid PRIMARY KEY,
  source_service text NOT NULL CHECK (source_service IN ('catalog', 'community', 'orders')),
  source_type text NOT NULL CHECK (source_type IN ('listing', 'message', 'review', 'order')),
  source_id text NOT NULL CHECK (char_length(source_id) BETWEEN 1 AND 64),
  owner_status text NOT NULL CHECK (owner_status IN ('held', 'blocked', 'published')),
  priority text NOT NULL CHECK (priority IN ('normal', 'low')),
  status text NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'approved', 'rejected')),
  text_copy text NOT NULL CHECK (char_length(text_copy) BETWEEN 1 AND 2000),
  checks jsonb NOT NULL DEFAULT '{}'::jsonb,
  reason text NOT NULL CHECK (char_length(reason) BETWEEN 1 AND 60),
  created_at timestamptz NOT NULL DEFAULT now(),
  decided_at timestamptz,
  decided_by text CHECK (char_length(decided_by) BETWEEN 1 AND 64),
  note text CHECK (char_length(note) <= 500),
  CONSTRAINT queue_items_one_per_source UNIQUE (source_service, source_type, source_id),
  CONSTRAINT queue_items_closed_has_decision CHECK ((status = 'open') = (decided_at IS NULL AND decided_by IS NULL))
);

-- The open queue in its reading order: normal before low, oldest first.
CREATE INDEX queue_items_open_idx ON queue_items ((CASE priority WHEN 'normal' THEN 0 ELSE 1 END), created_at, id) WHERE status = 'open';

CREATE TABLE audit_log (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  at timestamptz NOT NULL DEFAULT now(),
  actor_user_id text NOT NULL CHECK (char_length(actor_user_id) BETWEEN 1 AND 64),
  actor_name text NOT NULL CHECK (char_length(actor_name) BETWEEN 1 AND 60),
  action text NOT NULL CHECK (char_length(action) BETWEEN 1 AND 40),
  item_id uuid NOT NULL REFERENCES queue_items (id),
  decision text NOT NULL CHECK (decision IN ('approve', 'reject')),
  note text CHECK (char_length(note) <= 500),
  outcome text NOT NULL CHECK (char_length(outcome) BETWEEN 1 AND 40)
);

CREATE INDEX audit_log_newest_idx ON audit_log (at DESC, id DESC);

-- The role that runs this file owns both tables. The audit log is append-only: it may insert and read, never change or remove (F-MOD-04 R2).
REVOKE UPDATE, DELETE, TRUNCATE ON audit_log FROM CURRENT_USER;
