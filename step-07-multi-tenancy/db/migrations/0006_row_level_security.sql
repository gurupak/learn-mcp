-- 0006: Postgres itself keeps each company's rows apart, even if a query forgets its WHERE.
-- The code sets app.tenant_id to the company from the verified token, for one transaction.

DO $$
DECLARE
  name regclass;
BEGIN
  -- Every table that has a company, the old spreadsheet tables too.
  FOREACH name IN ARRAY ARRAY[
    'customers', 'categories', 'products', 'orders', 'order_items',
    'staging.flat_sales', 'staging.sales_1nf', 'staging.orders_2nf', 'staging.products_2nf', 'staging.order_items_2nf'
  ]::regclass[]
  LOOP
    EXECUTE format('ALTER TABLE %s ENABLE ROW LEVEL SECURITY', name);
    -- FORCE: the rule also holds for the owner of the table.
    EXECUTE format('ALTER TABLE %s FORCE ROW LEVEL SECURITY', name);

    -- USING: which rows a query may see. WITH CHECK: which rows it may write.
    -- With no company set, current_setting gives nothing, and nothing equals no org_id: no rows.
    EXECUTE format($policy$
      CREATE POLICY own_company ON %s
        USING      (org_id = current_setting('app.tenant_id', true))
        WITH CHECK (org_id = current_setting('app.tenant_id', true))
    $policy$, name);

    -- TRUNCATE empties a table without looking at the rule, so nobody may use it, not even the owner.
    EXECUTE format('REVOKE TRUNCATE ON %s FROM CURRENT_USER, connector', name);
  END LOOP;
END $$;
