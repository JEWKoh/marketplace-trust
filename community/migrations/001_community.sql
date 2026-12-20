-- Community tables (SPEC.md section 7.4). The role's search_path is the community schema, so nothing here names a schema.
-- No foreign key to another service: listing_id, seller_id, buyer_id and sender_id are copies.
CREATE TABLE messages (
  id uuid PRIMARY KEY,
  listing_id uuid NOT NULL,
  seller_id text NOT NULL CHECK (char_length(seller_id) BETWEEN 1 AND 64),
  buyer_id text NOT NULL CHECK (char_length(buyer_id) BETWEEN 1 AND 64),
  sender_id text NOT NULL CHECK (char_length(sender_id) BETWEEN 1 AND 64),
  body text NOT NULL CHECK (char_length(body) BETWEEN 1 AND 1000),
  status text NOT NULL CHECK (status IN ('pending', 'published', 'held', 'blocked')),
  hold_reason text CHECK (char_length(hold_reason) BETWEEN 1 AND 60),
  queued boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX messages_thread_idx ON messages (listing_id, buyer_id, created_at, id);
CREATE INDEX messages_seller_idx ON messages (seller_id, created_at DESC, id DESC);
CREATE INDEX messages_buyer_idx ON messages (buyer_id, created_at DESC, id DESC);
CREATE INDEX messages_unqueued_idx ON messages (created_at, id) WHERE queued = false AND status IN ('held', 'blocked');
