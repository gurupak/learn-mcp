// Runs once before all tests: makes an empty test database on the same Neon branch,
// and applies every migration to it. Your own data is never touched.
import { execFileSync } from "node:child_process";
import { Client } from "pg";

export const TEST_DATABASE = "step_06_test";
// A second one with row-level security switched off, only for test/queries.test.ts.
export const OPEN_DATABASE = "step_06_test_open";

// The same address and password as in .dev.vars, with another database name at the end.
//   DATABASE_URL            the owner: makes the tables and adds the test data
//   CONNECTOR_DATABASE_URL  the Worker's limited login
export function testDatabaseUrl(name: "DATABASE_URL" | "CONNECTOR_DATABASE_URL", database = TEST_DATABASE): string {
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

const remove = [TEST_DATABASE, OPEN_DATABASE].map((name) => `DROP DATABASE IF EXISTS ${name} WITH (FORCE)`);

export async function setup() {
  await run(process.env.DATABASE_URL!, ...remove);
  for (const name of [TEST_DATABASE, OPEN_DATABASE]) {
    const url = testDatabaseUrl("DATABASE_URL", name);
    await run(process.env.DATABASE_URL!, `CREATE DATABASE ${name}`);
    execFileSync("node", ["scripts/migrate.ts"], { env: { ...process.env, DATABASE_URL: url }, stdio: "inherit" });
  }

  await run(
    testDatabaseUrl("DATABASE_URL", OPEN_DATABASE),
    `DO $$ DECLARE t regclass; BEGIN
       FOR t IN SELECT polrelid::regclass FROM pg_policy LOOP
         EXECUTE format('ALTER TABLE %s DISABLE ROW LEVEL SECURITY', t);
       END LOOP;
     END $$`,
  );
}

export async function teardown() {
  await run(process.env.DATABASE_URL!, ...remove);
}
