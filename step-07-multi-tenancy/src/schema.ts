import { z } from "zod";
import { forTenant } from "./db";
import type { TenantContext } from "./tenant";

// The only tables the tool may describe. Our own schema_migrations stays out.
const TABLES = ["customers", "categories", "products", "orders", "order_items"];

export const tableSchema = z.object({
  table: z.string(),
  columns: z.array(z.object({ name: z.string(), type: z.string() })),
  keys: z.array(z.string()), // e.g. "FOREIGN KEY (org_id, customer_id) REFERENCES customers(org_id, customer_id)"
});

// Postgres describes its own tables in tables we can query: information_schema
// lists the columns, and pg_constraint lists the keys ('p' primary, 'f' foreign).
export async function describeTables(tenant: TenantContext): Promise<z.infer<typeof tableSchema>[]> {
  const { rows } = await forTenant(tenant, (db) =>
    db.query(
      `SELECT c.table_name AS "table",
              json_agg(json_build_object('name', c.column_name, 'type', c.data_type) ORDER BY c.ordinal_position) AS columns,
              (SELECT json_agg(pg_get_constraintdef(k.oid) ORDER BY k.contype DESC, k.conname)
               FROM pg_constraint AS k
               WHERE k.conrelid = c.table_name::regclass AND k.contype IN ('p', 'f')) AS keys
       FROM information_schema.columns AS c
       WHERE c.table_schema = 'public' AND c.table_name = ANY($1)
       GROUP BY c.table_name
       ORDER BY array_position($1, c.table_name::text)`,
      [TABLES],
    ),
  );
  return rows;
}
