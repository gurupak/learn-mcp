import { Client } from "pg";
import { databaseFor } from "./router";
import type { TenantContext } from "./tenant";

// The only way to the sales data. It opens a connection, tells Postgres which company is asking,
// does some work inside one transaction, and always closes the connection again.
// A tool can only write if it asks for "READ WRITE".
export async function forTenant<Result>(
  tenant: TenantContext,
  work: (db: Client) => Promise<Result>,
  mode: "READ ONLY" | "READ WRITE" = "READ ONLY",
): Promise<Result> {
  // The router picks the shared database, or the company's own one.
  const hyperdrive = await databaseFor(tenant);
  // Hyperdrive keeps real connections to Neon open and lends us one, so this is fast.
  // Its connection string is made for this Worker only: we never see Neon's password.
  const db = new Client({ connectionString: hyperdrive.connectionString });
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
    // The company comes from the verified token. true: only for this transaction, so the
    // next request that borrows this connection starts with no company, and sees nothing.
    await db.query("SELECT set_config('app.tenant_id', $1, true)", [tenant.orgId]);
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
