-- Orders tables (SPEC.md section 7.5). The role's search_path is the orders schema, so nothing here names a schema.
-- No foreign key to another service: buyer_id, buyer_name, listing_id, seller_id, title and unit_price_cents are copies.
-- No payment data is stored in any column (F-ORD-02).
CREATE TABLE orders (
  id uuid PRIMARY KEY,
  order_number bigint GENERATED ALWAYS AS IDENTITY (START WITH 1001) UNIQUE,
  buyer_id text NOT NULL CHECK (char_length(buyer_id) BETWEEN 1 AND 64),
  buyer_name text NOT NULL CHECK (char_length(buyer_name) BETWEEN 1 AND 60),
  total_cents integer NOT NULL CHECK (total_cents BETWEEN 100 AND 100000000),
  ship_name text NOT NULL CHECK (char_length(ship_name) BETWEEN 1 AND 100),
  ship_line1 text NOT NULL CHECK (char_length(ship_line1) BETWEEN 1 AND 100),
  ship_city text NOT NULL CHECK (char_length(ship_city) BETWEEN 1 AND 100),
  ship_postcode text NOT NULL CHECK (char_length(ship_postcode) BETWEEN 1 AND 100),
  ship_country text NOT NULL CHECK (char_length(ship_country) BETWEEN 1 AND 100),
  status text NOT NULL CHECK (status IN ('pending', 'published', 'held', 'blocked')),
  hold_reason text CHECK (char_length(hold_reason) BETWEEN 1 AND 60),
  fraud_score real CHECK (fraud_score BETWEEN 0 AND 1),
  queued boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE order_lines (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id uuid NOT NULL REFERENCES orders (id) ON DELETE CASCADE,
  position smallint NOT NULL CHECK (position BETWEEN 1 AND 10),
  listing_id uuid NOT NULL,
  seller_id text NOT NULL CHECK (char_length(seller_id) BETWEEN 1 AND 64),
  title text NOT NULL CHECK (char_length(title) BETWEEN 1 AND 80),
  unit_price_cents integer NOT NULL CHECK (unit_price_cents BETWEEN 100 AND 1000000),
  quantity smallint NOT NULL CHECK (quantity BETWEEN 1 AND 10),
  UNIQUE (order_id, position),
  UNIQUE (order_id, listing_id)
);

CREATE INDEX orders_buyer_created_idx ON orders (buyer_id, created_at DESC, id DESC);
CREATE INDEX orders_published_created_idx ON orders (created_at DESC, id DESC) WHERE status = 'published';
CREATE INDEX order_lines_seller_idx ON order_lines (seller_id, order_id);
CREATE INDEX order_lines_listing_idx ON order_lines (listing_id, order_id);
