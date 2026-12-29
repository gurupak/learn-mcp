// Runs once before all tests: makes an empty test database on the same Neon branch,
// and applies every migration to it. Your own data is never touched.
import { execFileSync } from "node:child_process";
import { Client } from "pg";

export const TEST_DATABASE = "step_05_test";

// The same address and password as DATABASE_URL, with another database name at the end.
export function testDatabaseUrl(): string {
  process.loadEnvFile(".dev.vars");
  const url = new URL(process.env.DATABASE_URL!);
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
  const url = testDatabaseUrl();
  await run(`DROP DATABASE IF EXISTS ${TEST_DATABASE} WITH (FORCE)`, `CREATE DATABASE ${TEST_DATABASE}`);
  execFileSync("node", ["scripts/migrate.ts"], { env: { ...process.env, DATABASE_URL: url }, stdio: "inherit" });
}

export async function teardown() {
  await run(`DROP DATABASE IF EXISTS ${TEST_DATABASE} WITH (FORCE)`);
}
