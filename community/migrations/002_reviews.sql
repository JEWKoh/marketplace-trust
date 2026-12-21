-- Product reviews (SPEC.md section 7.4). The role's search_path is the community schema, so nothing here names a schema.
-- No foreign key to another service: listing_id, seller_id and buyer_id are copies, and author_name is copied from identity when the review is saved.
-- disagreement is stored so that a published review whose stars and text disagree is still sent to moderation after a restart.
CREATE TABLE product_reviews (
  id uuid PRIMARY KEY,
  listing_id uuid NOT NULL,
  seller_id text NOT NULL CHECK (char_length(seller_id) BETWEEN 1 AND 64),
  buyer_id text NOT NULL CHECK (char_length(buyer_id) BETWEEN 1 AND 64),
  author_name text NOT NULL CHECK (char_length(author_name) BETWEEN 1 AND 60),
  stars smallint NOT NULL CHECK (stars BETWEEN 1 AND 5),
  body text NOT NULL CHECK (char_length(body) BETWEEN 1 AND 1000),
  sentiment_label text CHECK (sentiment_label IN ('positive', 'mixed', 'negative')),
  p_positive real CHECK (p_positive BETWEEN 0 AND 1),
  disagreement boolean NOT NULL DEFAULT false,
  status text NOT NULL CHECK (status IN ('pending', 'published', 'held', 'blocked')),
  hold_reason text CHECK (char_length(hold_reason) BETWEEN 1 AND 60),
  queued boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT product_reviews_one_per_buyer UNIQUE (listing_id, buyer_id)
);

CREATE INDEX product_reviews_listing_idx ON product_reviews (listing_id, created_at DESC, id DESC) WHERE status = 'published';
CREATE INDEX product_reviews_seller_idx ON product_reviews (seller_id, created_at DESC) WHERE status = 'published';
CREATE INDEX product_reviews_unqueued_idx ON product_reviews (created_at, id) WHERE queued = false AND (status IN ('held', 'blocked') OR (status = 'published' AND disagreement));
