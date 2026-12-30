import { env } from "cloudflare:workers";
import { Client } from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

// Logs in exactly as the Worker does, but without the READ ONLY transaction of src/db.ts,
// so these tests show what the role itself may do.
let db: Client;
beforeAll(async () => {
  db = new Client({ connectionString: env.HYPERDRIVE.connectionString });
  db.on("error", () => {}); // closing reports "socket closed", which is not a problem
  await db.connect();
});
afterAll(() => db.end());

describe("step 06 connector role", () => {
  it("is not an administrator and can't skip row-level security", async () => {
    const { rows } = await db.query("SELECT rolname, rolbypassrls, rolsuper, rolcreaterole, rolcreatedb FROM pg_roles WHERE rolname = current_user");
    expect(rows).toEqual([{ rolname: "connector", rolbypassrls: false, rolsuper: false, rolcreaterole: false, rolcreatedb: false }]);
  });

  it("belongs to no other role, so it gets no rights from one", async () => {
    const { rows } = await db.query("SELECT roleid::regrole::text AS role FROM pg_auth_members WHERE member = current_user::regrole");
    expect(rows).toEqual([]);
  });

  it.each([
    "UPDATE products SET current_price = 1",
    "DELETE FROM orders",
    "TRUNCATE order_items",
    "INSERT INTO categories (org_id, name) VALUES ('demo-company', 'Toys')",
    "CREATE TABLE notes (id integer)",
    "SELECT * FROM schema_migrations",
  ])("may not run: %s", async (sql) => {
    await expect(db.query(sql)).rejects.toThrow("permission denied");
  });

  it("may not drop or change a table", async () => {
    await expect(db.query("DROP TABLE orders")).rejects.toThrow("must be owner");
    await expect(db.query("ALTER TABLE orders ADD COLUMN note text")).rejects.toThrow("must be owner");
  });
});
