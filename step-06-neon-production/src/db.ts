import { env } from "cloudflare:workers";
import { Client } from "pg";

// Opens a connection to Neon, does some work with it, and always closes it again.
// A Worker keeps nothing between requests, so every tool call opens its own.
export async function withDatabase<Result>(work: (db: Client) => Promise<Result>): Promise<Result> {
  const db = new Client({
    connectionString: env.DATABASE_URL,
    // Our tools only read. With this setting Postgres itself refuses any write,
    // even if we make a mistake in a query one day.
    options: "-c default_transaction_read_only=on",
  });
  // A dropped connection is logged here instead of crashing the request.
  // Closing it ourselves also reports "socket closed", and that one is not a problem.
  let closing = false;
  db.on("error", (error) => {
    if (!closing) console.error("Lost the database connection:", error.message);
  });

  await db.connect();
  try {
    return await work(db);
  } finally {
    closing = true;
    await db.end();
  }
}
