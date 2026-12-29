// Copies the demo company's sales into your own company, so you see them when you sign in.
//   npm run copy-demo:live -- <your company ID>     uses .dev.vars.live (your step-05 branch)
import { readFile } from "node:fs/promises";
import { Client } from "pg";

const companyId = process.argv[2];
if (!companyId) throw new Error("Add your company ID: npm run copy-demo:live -- <company ID>");

const client = new Client({ connectionString: process.env.DATABASE_URL });
client.on("error", (error) => console.error("Lost the database connection:", error.message));
await client.connect();
console.log(`Connected to ${client.host}`);

// Remove the comments, then cut the file into its separate statements.
const file = await readFile("db/copy_demo_company.sql", "utf8");
const statements = file.replace(/--.*/g, "").split(";").map((sql) => sql.trim()).filter(Boolean);

try {
  await client.query("BEGIN"); // all or nothing, like the migrations
  for (const sql of statements) {
    const { rowCount } = await client.query(sql, [companyId]);
    console.log(`${sql.split(/\s+/)[2]}: ${rowCount} rows added`);
  }
  await client.query("COMMIT");
} finally {
  await client.end(); // closing without COMMIT undoes everything
}
