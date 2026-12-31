import { env } from "cloudflare:workers";
import { Client } from "pg";

// Opens a connection, does some work inside one transaction, and always closes it again.
// A tool can only write if it asks for "READ WRITE".
export async function withDatabase<Result>(
  work: (db: Client) => Promise<Result>,
  mode: "READ ONLY" | "READ WRITE" = "READ ONLY",
): Promise<Result> {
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
    // The mode ends with the transaction. In READ ONLY, Postgres refuses any write.
    await db.query(`BEGIN ${mode}`);
    const result = await work(db);
    await db.query("COMMIT");
    return result;
  } catch (error) {
    // Undo everything, so a write never stays half done. If the connection itself is gone, there is nothing left to undo.
    await db.query("ROLLBACK").catch(() => {});
    throw error;
  } finally {
    closing = true;
    await db.end();
  }
}
