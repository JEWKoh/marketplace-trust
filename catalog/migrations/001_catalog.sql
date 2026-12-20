-- Catalog tables (SPEC.md section 7.3). The role's search_path is the catalog schema, so nothing here names a schema.
-- No foreign key to another service: seller_id and seller_name are copies from identity.
CREATE TABLE categories (
  slug text PRIMARY KEY CHECK (slug ~ '^[a-z0-9-]{1,40}$'),
  name text NOT NULL CHECK (char_length(name) BETWEEN 1 AND 60),
  sort_order integer NOT NULL
);

CREATE TABLE listings (
  id uuid PRIMARY KEY,
  seller_id text NOT NULL CHECK (char_length(seller_id) BETWEEN 1 AND 64),
  seller_name text NOT NULL CHECK (char_length(seller_name) BETWEEN 1 AND 60),
  title text NOT NULL CHECK (char_length(title) BETWEEN 1 AND 80),
  description text NOT NULL CHECK (char_length(description) BETWEEN 1 AND 2000),
  price_cents integer NOT NULL CHECK (price_cents BETWEEN 100 AND 1000000),
  category_slug text NOT NULL REFERENCES categories (slug),
  picture_key text NOT NULL CHECK (char_length(picture_key) BETWEEN 1 AND 40),
  status text NOT NULL CHECK (status IN ('pending', 'published', 'held', 'blocked')),
  hold_reason text CHECK (char_length(hold_reason) BETWEEN 1 AND 60),
  archived boolean NOT NULL DEFAULT false,
  queued boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX listings_published_created_idx ON listings (created_at DESC, id DESC) WHERE status = 'published' AND NOT archived;
CREATE INDEX listings_seller_created_idx ON listings (seller_id, created_at DESC, id DESC);
CREATE INDEX listings_category_idx ON listings (category_slug);
