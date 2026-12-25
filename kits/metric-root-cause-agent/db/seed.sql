SELECT setseed(0.42);
-- Run this whole file in one go, after schema.sql.
-- Synthetic data: Jan-Jun 2026, days 1-28 of each month, so month length never skews a comparison.
-- Planted anomaly 1: March, West, Electronics, Retail orders fall about 90%.
-- Planted anomaly 2: June, Desk gets a 35% discount (units unchanged, revenue down).

INSERT INTO regions (region_name) VALUES ('North'),('South'),('East'),('West');

INSERT INTO products (product_name, category, base_price) VALUES
  ('Laptop','Electronics',800), ('Smartphone','Electronics',500), ('Headphones','Electronics',80),
  ('Office Chair','Furniture',150), ('Desk','Furniture',300),
  ('Jacket','Apparel',90), ('Sneakers','Apparel',70);

INSERT INTO orders (order_date, region_id, product_id, channel, quantity, discount_pct, revenue)
SELECT order_date, region_id, product_id, channel, qty, disc,
       round((qty * base_price * (1 - disc) * (0.98 + r_price * 0.04))::numeric, 2)
FROM (
  SELECT s.*,
         2 + floor(random() * 3)::int AS qty,
         random() AS r_price,
         random() AS r_keep,
         CASE WHEN product_name = 'Desk' AND to_char(order_date,'YYYY-MM') = '2026-06'
              THEN 0.35 ELSE 0 END AS disc
  FROM (
    SELECT d::date AS order_date, r.region_id, r.region_name,
           p.product_id, p.product_name, p.category, p.base_price, c.channel
    FROM generate_series('2026-01-01'::date, '2026-06-28'::date, interval '1 day') AS d
    CROSS JOIN regions r
    CROSS JOIN products p
    CROSS JOIN (VALUES ('Online',1), ('Retail',1), ('Retail',2)) AS c(channel, slot)
    WHERE extract(day FROM d) <= 28
    ORDER BY d, r.region_id, p.product_id, c.channel, c.slot
  ) s
) x
WHERE NOT (region_name = 'West' AND category = 'Electronics' AND channel = 'Retail'
           AND to_char(order_date,'YYYY-MM') = '2026-03' AND r_keep > 0.10);
