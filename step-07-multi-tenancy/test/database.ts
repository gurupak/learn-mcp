// Runs once before all tests: makes empty test databases on the dev branches,
// and applies every migration to them. Your own data is never touched.
import { execFileSync } from "node:child_process";
import { Client } from "pg";

export const TEST_DATABASE = "step_07_test";
// A second one with row-level security switched off, only for test/queries.test.ts.
export const OPEN_DATABASE = "step_07_test_open";
// The enterprise company's own test database, in its own Neon project.
export const ENTERPRISE_DATABASE = "step_07_test_enterprise";

// The same address and password as in .dev.vars, with another database name at the end.
//   DATABASE_URL            the owner: makes the tables and adds the test data
//   CONNECTOR_DATABASE_URL  the Worker's limited login
//   (the two ENTERPRISE names are the same, for the enterprise company's database)
type UrlName = "DATABASE_URL" | "CONNECTOR_DATABASE_URL" | "ENTERPRISE_DATABASE_URL" | "CONNECTOR_ENTERPRISE_DATABASE_URL";
export function testDatabaseUrl(name: UrlName, database = TEST_DATABASE): string {
  process.loadEnvFile(".dev.vars");
  const url = new URL(process.env[name]!);
  url.pathname = database;
  return url.href;
}

async function run(url: string, ...statements: string[]) {
  const client = new Client({ connectionString: url });
  await client.connect();
  for (const sql of statements) await client.query(sql);
  await client.end();
}

async function removeAll() {
  const remove = (name: string) => `DROP DATABASE IF EXISTS ${name} WITH (FORCE)`;
  await run(process.env.DATABASE_URL!, remove(TEST_DATABASE), remove(OPEN_DATABASE));
  await run(process.env.ENTERPRISE_DATABASE_URL!, remove(ENTERPRISE_DATABASE));
}

export async function setup() {
  const test = testDatabaseUrl("DATABASE_URL");
  const open = testDatabaseUrl("DATABASE_URL", OPEN_DATABASE);
  const enterprise = testDatabaseUrl("ENTERPRISE_DATABASE_URL", ENTERPRISE_DATABASE);

  await removeAll();
  await run(process.env.DATABASE_URL!, `CREATE DATABASE ${TEST_DATABASE}`, `CREATE DATABASE ${OPEN_DATABASE}`);
  await run(process.env.ENTERPRISE_DATABASE_URL!, `CREATE DATABASE ${ENTERPRISE_DATABASE}`);

  // The real migration script updates every database in one run. It runs twice, because we have two shared ones.
  for (const shared of [test, open]) {
    execFileSync("node", ["scripts/migrate.ts"], { env: { ...process.env, DATABASE_URL: shared, ENTERPRISE_DATABASE_URL: enterprise }, stdio: "inherit" });
  }

  await run(
    open,
    `DO $$ DECLARE t regclass; BEGIN
       FOR t IN SELECT polrelid::regclass FROM pg_policy LOOP
         EXECUTE format('ALTER TABLE %s DISABLE ROW LEVEL SECURITY', t);
       END LOOP;
     END $$`,
  );
}

export const teardown = removeAll;
