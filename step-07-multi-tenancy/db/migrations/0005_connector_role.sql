-- 0005: a limited login for the Worker, called "connector".
-- The owner role runs these migrations. The Worker never uses it again.

-- A role belongs to the whole Neon branch, not to one database, so it may already exist.
DO $$
BEGIN
  IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'connector') THEN
    -- NOBYPASSRLS: this role can never skip row-level security, which we add later.
    -- No password here, because this file is public. "npm run connector" sets it.
    CREATE ROLE connector LOGIN NOBYPASSRLS;
  END IF;
END $$;

-- A new role may do nothing, so we list each thing it may do.
GRANT USAGE ON SCHEMA public, staging TO connector; -- may look inside these schemas

-- Read the business tables, and the old spreadsheet for compare_designs.
GRANT SELECT ON customers, categories, products, orders, order_items, staging.flat_sales TO connector;

-- Add new orders. There is no UPDATE and no DELETE on purpose: no tool needs them.
GRANT INSERT ON orders, order_items TO connector;
