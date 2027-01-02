-- Copies the demo company's sales into another company ($1), so you can see them when you sign in.
-- Not a migration: it changes data, not the design. Running it twice adds nothing new.
-- The IDs can stay the same, because the company is part of every key.
--
-- Row-level security shows one company at a time, so this takes two steps inside one transaction:
-- first be the demo company and put its rows aside, then be the new company and add them.

SELECT set_config('app.tenant_id', 'demo-company', true);

-- A temporary table is private to this connection, and ON COMMIT DROP removes it at the end.
CREATE TEMP TABLE demo_customers   ON COMMIT DROP AS SELECT * FROM customers   WHERE org_id = 'demo-company';
CREATE TEMP TABLE demo_categories  ON COMMIT DROP AS SELECT * FROM categories  WHERE org_id = 'demo-company';
CREATE TEMP TABLE demo_products    ON COMMIT DROP AS SELECT * FROM products    WHERE org_id = 'demo-company';
CREATE TEMP TABLE demo_orders      ON COMMIT DROP AS SELECT * FROM orders      WHERE org_id = 'demo-company';
CREATE TEMP TABLE demo_order_items ON COMMIT DROP AS SELECT * FROM order_items WHERE org_id = 'demo-company';
CREATE TEMP TABLE demo_flat_sales  ON COMMIT DROP AS SELECT * FROM staging.flat_sales WHERE org_id = 'demo-company';

SELECT set_config('app.tenant_id', $1, true);

INSERT INTO customers (org_id, customer_id, name, email, city)
SELECT $1, customer_id, name, email, city FROM demo_customers
ON CONFLICT DO NOTHING;

INSERT INTO categories (org_id, category_id, name)
SELECT $1, category_id, name FROM demo_categories
ON CONFLICT DO NOTHING;

INSERT INTO products (org_id, product_id, category_id, name, current_price)
SELECT $1, product_id, category_id, name, current_price FROM demo_products
ON CONFLICT DO NOTHING;

INSERT INTO orders (org_id, order_id, customer_id, order_date)
SELECT $1, order_id, customer_id, order_date FROM demo_orders
ON CONFLICT DO NOTHING;

INSERT INTO order_items (org_id, order_id, product_id, quantity, unit_price)
SELECT $1, order_id, product_id, quantity, unit_price FROM demo_order_items
ON CONFLICT DO NOTHING;

-- The old spreadsheet too, for compare_designs.
INSERT INTO staging.flat_sales
SELECT $1, sheet_row, order_no, order_date, customer_name, customer_email, customer_city, product_name, category, unit_price, quantity
FROM demo_flat_sales
ON CONFLICT DO NOTHING;
