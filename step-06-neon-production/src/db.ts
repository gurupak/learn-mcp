import { env } from "cloudflare:workers";
import { Client } from "pg";

// Opens a connection, does some work inside one transaction, and always closes it again.
export async function withDatabase<Result>(work: (db: Client) => Promise<Result>): Promise<Result> {
  // Hyperdrive keeps real connections to Neon open and lends us one, so this is fast.
  // Its connection string is made for this Worker only: we never see Neon's password.
  const db = new Client({ connectionString: env.HYPERDRIVE.connectionString });
  // A dropped connection is logged here instead of crashing the request.
  // Closing it ourselves also reports "socket closed", and that one is not a problem.
  let closing = false;
  db.on("error", (error) => {
    if (!closing) console.error("Lost the database connection:", error.message);
  });

  await db.connect();
  try {
    // The connection is shared, so a setting must not stay behind on it.
    // READ ONLY ends with the transaction. Postgres refuses any write until then.
    await db.query("BEGIN READ ONLY");
    const result = await work(db);
    await db.query("COMMIT");
    return result;
  } catch (error) {
    // Undo everything. If the connection itself is gone, there is nothing left to undo.
    await db.query("ROLLBACK").catch(() => {});
    throw error;
  } finally {
    closing = true;
    await db.end();
  }
}
