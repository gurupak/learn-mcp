import type { Client } from "pg";

// Runs db/copy_demo_company.sql for one company, all or nothing. The tests use it too.
export async function copyDemoInto(client: Client, file: string, companyId: string, log = (_line: string) => {}) {
  // Remove the comments, then cut the file into its separate statements.
  const statements = file.replace(/--.*/g, "").split(";").map((sql) => sql.trim()).filter(Boolean);
  await client.query("BEGIN");
  for (const sql of statements) {
    const { rowCount } = await client.query(sql, sql.includes("$1") ? [companyId] : []);
    if (sql.startsWith("INSERT")) log(`${sql.split(/\s+/)[2]}: ${rowCount} rows added`);
  }
  await client.query("COMMIT");
}
