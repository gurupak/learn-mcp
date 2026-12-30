// Runs once before all tests: makes an empty test database on the same Neon branch,
// and applies every migration to it. Your own data is never touched.
import { execFileSync } from "node:child_process";
import { Client } from "pg";

export const TEST_DATABASE = "step_06_test";

// The same address and password as in .dev.vars, with another database name at the end.
//   DATABASE_URL            the owner: makes the tables and adds the test data
//   CONNECTOR_DATABASE_URL  the Worker's limited login
export function testDatabaseUrl(name: "DATABASE_URL" | "CONNECTOR_DATABASE_URL"): string {
  process.loadEnvFile(".dev.vars");
  const url = new URL(process.env[name]!);
  url.pathname = TEST_DATABASE;
  return url.href;
}

async function run(...statements: string[]) {
  const client = new Client({ connectionString: process.env.DATABASE_URL });
  await client.connect();
  for (const sql of statements) await client.query(sql);
  await client.end();
}

export async function setup() {
  const url = testDatabaseUrl("DATABASE_URL");
  await run(`DROP DATABASE IF EXISTS ${TEST_DATABASE} WITH (FORCE)`, `CREATE DATABASE ${TEST_DATABASE}`);
  execFileSync("node", ["scripts/migrate.ts"], { env: { ...process.env, DATABASE_URL: url }, stdio: "inherit" });
}

export async function teardown() {
  await run(`DROP DATABASE IF EXISTS ${TEST_DATABASE} WITH (FORCE)`);
}
