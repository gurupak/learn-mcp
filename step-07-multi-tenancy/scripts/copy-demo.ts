// Copies the demo company's sales into your own company, so you see them when you sign in.
//   npm run copy-demo:live -- <company ID>              into the shared database
//   npm run copy-demo-enterprise:live -- <company ID>   into the enterprise company's own database
import { readFile } from "node:fs/promises";
import { Client } from "pg";
import { copyDemoInto } from "./run-copy.ts";

const [, , database, companyId] = process.argv; // package.json fills in the first one
if (!companyId) throw new Error("Add your company ID: npm run copy-demo:live -- <company ID>");

const client = new Client({ connectionString: process.env[database] });
client.on("error", (error) => console.error("Lost the database connection:", error.message));
await client.connect();
console.log(`Connected to ${client.host}`);

try {
  await copyDemoInto(client, await readFile("db/copy_demo_company.sql", "utf8"), companyId, console.log);
} finally {
  await client.end(); // closing without COMMIT undoes everything
}
