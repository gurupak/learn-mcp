// Applies the SQL files in db/migrations/ to EVERY company database: in order, and each one only once.
//   npm run migrate        uses .dev.vars       (your dev branches)
//   npm run migrate:live   uses .dev.vars.live  (your live branches)
import { readdir, readFile } from "node:fs/promises";
import { Client } from "pg";

// The shared database, and one line for each enterprise company.
const DATABASES = ["DATABASE_URL", "ENTERPRISE_DATABASE_URL"];

// Check all the addresses first, so we never update one database and then find out that another is missing.
for (const name of DATABASES) {
  if (!process.env[name]) throw new Error(`${name} is missing. Add it to .dev.vars or .dev.vars.live first.`);
}

// If one database fails, the script stops. Run it again after the fix: each database
// keeps its own list of finished files, so nothing runs twice.
for (const name of DATABASES) await migrate(process.env[name]!);

async function migrate(url: string) {
  const folder = "db/migrations"; // npm runs this script from the step folder
  const client = new Client({ connectionString: url });
  // Without this listener, a dropped connection would crash the script with no clear message.
  client.on("error", (error) => console.error("Lost the database connection:", error.message));

  await client.connect();
  // Show where we are (never the password), so a wrong branch is easy to notice.
  console.log(`Connected to ${client.host}`);

  try {
    // Our own list of the files that already ran. The file name is the primary key,
    // so the same file can't be recorded twice.
    await client.query(`
      CREATE TABLE IF NOT EXISTS schema_migrations (
        filename   text PRIMARY KEY,
        applied_at timestamptz NOT NULL DEFAULT now()
      )`);

    const done = await client.query<{ filename: string }>("SELECT filename FROM schema_migrations");
    const alreadyRan = new Set(done.rows.map((row) => row.filename));

    // 0001_, 0002_, 0003_ ... sort into the right order by name.
    const files = (await readdir(folder)).filter((name) => name.endsWith(".sql")).sort();
    const waiting = files.filter((name) => !alreadyRan.has(name));

    for (const name of waiting) {
      // A transaction is all or nothing: if one line of the file fails, the whole file is undone.
      await client.query("BEGIN");
      try {
        await client.query(await readFile(`${folder}/${name}`, "utf8"));
        await client.query("INSERT INTO schema_migrations (filename) VALUES ($1)", [name]);
        await client.query("COMMIT");
      } catch (error) {
        await client.query("ROLLBACK");
        throw new Error(`${name} failed, and its changes were undone.`, { cause: error });
      }
      console.log(`Applied ${name}`);
    }

    console.log(`${waiting.length} new, ${alreadyRan.size} already applied.`);
  } finally {
    await client.end();
  }
}
