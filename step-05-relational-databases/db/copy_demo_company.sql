-- Copies the demo company's sales into another company ($1), so you can see them when you sign in.
-- Not a migration: it changes data, not the design. Running it twice adds nothing new.
-- The IDs can stay the same, because the company is part of every key.

INSERT INTO customers (org_id, customer_id, name, email, city)
SELECT $1, customer_id, name, email, city FROM customers WHERE org_id = 'demo-company'
ON CONFLICT DO NOTHING;

INSERT INTO categories (org_id, category_id, name)
SELECT $1, category_id, name FROM categories WHERE org_id = 'demo-company'
ON CONFLICT DO NOTHING;

INSERT INTO products (org_id, product_id, category_id, name, current_price)
SELECT $1, product_id, category_id, name, current_price FROM products WHERE org_id = 'demo-company'
ON CONFLICT DO NOTHING;

INSERT INTO orders (org_id, order_id, customer_id, order_date)
SELECT $1, order_id, customer_id, order_date FROM orders WHERE org_id = 'demo-company'
ON CONFLICT DO NOTHING;

INSERT INTO order_items (org_id, order_id, product_id, quantity, unit_price)
SELECT $1, order_id, product_id, quantity, unit_price FROM order_items WHERE org_id = 'demo-company'
ON CONFLICT DO NOTHING;

-- The old spreadsheet too, for compare_designs.
INSERT INTO staging.flat_sales
SELECT $1, sheet_row, order_no, order_date, customer_name, customer_email, customer_city, product_name, category, unit_price, quantity
FROM staging.flat_sales WHERE org_id = 'demo-company'
ON CONFLICT DO NOTHING;
