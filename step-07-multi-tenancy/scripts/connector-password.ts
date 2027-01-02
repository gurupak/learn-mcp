// Gives the connector role a new random password in each database, and saves its connection string.
//   npm run connector        for .dev.vars       (your dev branches)
//   npm run connector:live   for .dev.vars.live  (your live branches)
// A database that already has a saved connector login is skipped, because a new password
// would lock out the Hyperdrive that still uses the old one.
import { randomBytes } from "node:crypto";
import { readFile, writeFile } from "node:fs/promises";
import { Client } from "pg";

const file = process.argv[2]; // .dev.vars or .dev.vars.live
process.loadEnvFile(file);

for (const owner of ["DATABASE_URL", "ENTERPRISE_DATABASE_URL"]) {
  const connector = `CONNECTOR_${owner}`;
  const url = new URL(process.env[owner]!); // the owner's connection string
  const saved = process.env[connector];
  if (saved && new URL(saved).hostname === url.hostname) {
    console.log(`Skipped ${url.hostname}: its connector login is already saved`);
    continue;
  }

  const client = new Client({ connectionString: url.href });
  await client.connect();
  const password = randomBytes(24).toString("hex"); // only 0-9 and a-f, so it is safe inside the quotes
  await client.query(`ALTER ROLE connector PASSWORD '${password}'`);
  await client.end();

  // Same address and database, but with the connector's name and password.
  url.username = "connector";
  url.password = password;

  // Replace the old line if there is one. The password is never shown on the screen.
  const otherLines = (await readFile(file, "utf8")).split("\n").filter((line) => line && !line.startsWith(`${connector}=`));
  await writeFile(file, [...otherLines, `${connector}=${url.href}`, ""].join("\n"));
  console.log(`New password set on ${url.hostname}, and saved in ${file}`);
}
