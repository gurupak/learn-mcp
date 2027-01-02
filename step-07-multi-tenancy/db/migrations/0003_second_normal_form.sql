-- 0003: second normal form (2NF). Rule: every column needs the whole key, not just a part of it.
-- The key of sales_1nf is (order_no, product_name) inside one company. Broken by:
--   order_date and the customer columns: they need only the order
--   category: it needs only the product

-- One row per order.
CREATE TABLE staging.orders_2nf (
  org_id         text    NOT NULL,
  order_no       integer NOT NULL,
  order_date     date    NOT NULL,
  customer_name  text    NOT NULL,
  customer_email text    NOT NULL,
  customer_city  text    NOT NULL,
  PRIMARY KEY (org_id, order_no)
);

-- DISTINCT drops the repeats: an order with three lines becomes one row.
INSERT INTO staging.orders_2nf
SELECT DISTINCT org_id, order_no, order_date, customer_name, customer_email, customer_city
FROM staging.sales_1nf;

-- One row per product, with today's price.
CREATE TABLE staging.products_2nf (
  org_id        text          NOT NULL,
  product_name  text          NOT NULL,
  category      text          NOT NULL,
  current_price numeric(12,2) NOT NULL,
  PRIMARY KEY (org_id, product_name)
);

-- DISTINCT ON keeps the first row for each product. The newest order comes first,
-- so the row we keep has the newest price.
INSERT INTO staging.products_2nf
SELECT DISTINCT ON (org_id, product_name) org_id, product_name, category, unit_price
FROM staging.sales_1nf
ORDER BY org_id, product_name, order_date DESC, order_no DESC;

-- One row per product in an order.
CREATE TABLE staging.order_items_2nf (
  org_id       text          NOT NULL,
  order_no     integer       NOT NULL,
  product_name text          NOT NULL,
  quantity     integer       NOT NULL,
  unit_price   numeric(12,2) NOT NULL, -- a copy on purpose: the price on the day of the sale
  PRIMARY KEY (org_id, order_no, product_name),
  -- Foreign keys: a line can't point at an order or a product that doesn't exist.
  FOREIGN KEY (org_id, order_no) REFERENCES staging.orders_2nf,
  FOREIGN KEY (org_id, product_name) REFERENCES staging.products_2nf
);

INSERT INTO staging.order_items_2nf
SELECT org_id, order_no, product_name, quantity, unit_price
FROM staging.sales_1nf;
