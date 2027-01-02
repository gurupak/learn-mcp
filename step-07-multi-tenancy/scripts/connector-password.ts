// Gives the connector role a new random password, and saves its connection string.
//   npm run connector        for .dev.vars       (your step-07-dev branch)
//   npm run connector:live   for .dev.vars.live  (your step-07 branch)
import { randomBytes } from "node:crypto";
import { readFile, writeFile } from "node:fs/promises";
import { Client } from "pg";

const file = process.argv[2]; // .dev.vars or .dev.vars.live
process.loadEnvFile(file);
const url = new URL(process.env.DATABASE_URL!); // the owner's connection string

const client = new Client({ connectionString: url.href });
await client.connect();
const password = randomBytes(24).toString("hex"); // only 0-9 and a-f, so it is safe inside the quotes
await client.query(`ALTER ROLE connector PASSWORD '${password}'`);
await client.end();

// Same address and database, but with the connector's name and password.
url.username = "connector";
url.password = password;

// Replace the old line if there is one. The password is never shown on the screen.
const otherLines = (await readFile(file, "utf8")).split("\n").filter((line) => line && !line.startsWith("CONNECTOR_DATABASE_URL="));
await writeFile(file, [...otherLines, `CONNECTOR_DATABASE_URL=${url.href}`, ""].join("\n"));
console.log(`New password set on ${url.hostname}, and saved in ${file}`);
