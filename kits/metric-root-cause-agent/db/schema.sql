-- Use an empty database. This stops with an error if the tables already exist;
-- in that case do not run seed.sql.

CREATE TABLE regions (
  region_id   serial PRIMARY KEY,
  region_name text NOT NULL
);
CREATE TABLE products (
  product_id   serial PRIMARY KEY,
  product_name text NOT NULL,
  category     text NOT NULL,
  base_price   numeric(10,2) NOT NULL
);
CREATE TABLE orders (
  order_id     serial PRIMARY KEY,
  order_date   date NOT NULL,
  region_id    int NOT NULL REFERENCES regions,
  product_id   int NOT NULL REFERENCES products,
  channel      text NOT NULL CHECK (channel IN ('Online','Retail')),
  quantity     int NOT NULL,
  discount_pct numeric(4,2) NOT NULL,
  revenue      numeric(12,2) NOT NULL
);

-- Dropping tables also drops grants, so restore them for the read-only user.
DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'lamatic_reader') THEN
    GRANT USAGE ON SCHEMA public TO lamatic_reader;
    GRANT SELECT ON regions, products, orders TO lamatic_reader;
  END IF;
END $$;
