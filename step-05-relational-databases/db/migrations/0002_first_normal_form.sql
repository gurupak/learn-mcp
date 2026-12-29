-- 0002: first normal form (1NF). Rule: each cell holds one value.
-- Broken by: product_name, category, unit_price and quantity, which sometimes hold a list.

CREATE TABLE staging.sales_1nf (
  org_id         text          NOT NULL,
  order_no       integer       NOT NULL,
  order_date     date          NOT NULL,
  customer_name  text          NOT NULL,
  customer_email text          NOT NULL,
  customer_city  text          NOT NULL,
  product_name   text          NOT NULL,
  category       text          NOT NULL,
  unit_price     numeric(12,2) NOT NULL, -- one value per cell, so it can be a real number now
  quantity       integer       NOT NULL,
  -- One order has many products, so it takes both columns to point at one row.
  PRIMARY KEY (org_id, order_no, product_name)
);

INSERT INTO staging.sales_1nf
SELECT
  s.org_id, s.order_no, s.order_date,
  s.customer_name, s.customer_email, s.customer_city,
  item.product_name, item.category,
  item.unit_price::numeric, -- ::numeric turns the text '760' into the number 760
  item.quantity::integer
FROM staging.flat_sales AS s
-- string_to_array cuts 'Turmeric 200g, Sugar 5kg' into two values at the comma, and unnest
-- gives each one its own row. The four lists stay in step: first with first, second with second.
CROSS JOIN LATERAL unnest(
  string_to_array(s.product_name, ', '),
  string_to_array(s.category, ', '),
  string_to_array(s.unit_price, ', '),
  string_to_array(s.quantity, ', ')
) AS item (product_name, category, unit_price, quantity);
