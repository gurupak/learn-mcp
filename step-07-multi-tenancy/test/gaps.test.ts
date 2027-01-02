import { env } from "cloudflare:workers";
import { Client } from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

// Row-level security has gaps (book lesson 19.10). These tests ask Postgres about its own
// tables, functions and views, so they also catch one that somebody adds later.
let db: Client;
beforeAll(async () => {
  db = new Client({ connectionString: env.OWNER_DATABASE_URL });
  db.on("error", () => {}); // closing reports "socket closed", which is not a problem
  await db.connect();
});
afterAll(() => db.end());

const names = async (sql: string) => (await db.query<{ name: string }>(sql)).rows.map((row) => row.name);
const OURS = "n.nspname NOT IN ('pg_catalog', 'information_schema') AND n.nspname NOT LIKE 'pg\\_%'";

describe("step 07 gaps around row-level security", () => {
  it("every table with a company has row-level security, forced", async () => {
    const tables = (condition: string) => names(`
      SELECT c.oid::regclass::text AS name FROM pg_class c
      JOIN pg_namespace n ON n.oid = c.relnamespace
      JOIN pg_attribute a ON a.attrelid = c.oid AND a.attname = 'org_id'
      WHERE c.relkind IN ('r', 'p') AND ${OURS} AND ${condition}`);
    expect(await tables("true")).toHaveLength(10);
    expect(await tables("NOT (c.relrowsecurity AND c.relforcerowsecurity)")).toEqual([]);
  });

  it("the company is part of every primary key", async () => {
    expect(await names(`
      SELECT c.oid::regclass::text AS name FROM pg_class c
      JOIN pg_attribute a ON a.attrelid = c.oid AND a.attname = 'org_id'
      JOIN pg_constraint k ON k.conrelid = c.oid AND k.contype IN ('p', 'u')
      WHERE NOT a.attnum = ANY(k.conkey)`)).toEqual([]);
  });

  it("neither role may TRUNCATE, because TRUNCATE ignores row-level security", async () => {
    expect(await names(`
      SELECT r.rolname || ' on ' || p.polrelid::regclass AS name
      FROM pg_policy p CROSS JOIN pg_roles r
      WHERE r.rolname IN ('connector', current_user) AND has_table_privilege(r.rolname, p.polrelid, 'TRUNCATE')`)).toEqual([]);
  });

  it("the connector reaches no function that runs with its owner's rights", async () => {
    expect(await names(`
      SELECT p.oid::regprocedure::text AS name FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
      WHERE p.prosecdef AND ${OURS} AND has_schema_privilege('connector', n.oid, 'USAGE')
        AND has_function_privilege('connector', p.oid, 'EXECUTE')`)).toEqual([]);
  });

  it("the connector reaches no view that skips row-level security", async () => {
    expect(await names(`
      SELECT c.oid::regclass::text AS name FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
      WHERE (c.relkind = 'm' OR (c.relkind = 'v' AND NOT coalesce(c.reloptions::text, '') ~ 'security_invoker=(true|on|1)'))
        AND ${OURS} AND has_schema_privilege('connector', n.oid, 'USAGE') AND has_table_privilege('connector', c.oid, 'SELECT')`)).toEqual([]);
  });
});
