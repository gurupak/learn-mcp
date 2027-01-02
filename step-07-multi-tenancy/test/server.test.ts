import { beforeAll, describe, expect, it, vi } from "vitest";
import { forTenant } from "../src/db";
import { useTool } from "./ask";
import { connect, createTables } from "./sign-in";

let person: Awaited<ReturnType<typeof connect>>;
beforeAll(async () => {
  await createTables();
  person = await connect("tester");
});

describe("step 07 describe_schema", () => {
  it("shows the five tables and the keys that link them", async () => {
    const { tables } = (await useTool(person, "describe_schema")).structuredContent;
    expect(tables.map((t: { table: string }) => t.table)).toEqual(["customers", "categories", "products", "orders", "order_items"]);

    const orders = tables.find((t: { table: string }) => t.table === "orders");
    expect(orders.columns).toContainEqual({ name: "order_date", type: "date" });
    expect(orders.keys).toEqual([
      "PRIMARY KEY (org_id, order_id)",
      "FOREIGN KEY (org_id, customer_id) REFERENCES customers(org_id, customer_id)",
    ]);
  });
});

describe("step 07 database connection", () => {
  const caller = { userId: "test", orgId: "demo-company", role: "admin", tier: "shared" as const };

  it("can't change anything", async () => {
    const attempt = forTenant(caller, (db) => db.query("DELETE FROM order_items"));
    await expect(attempt).rejects.toThrow("read-only transaction");
  });

  it("closes without reporting a lost connection", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    await forTenant(caller, (db) => db.query("SELECT 1"));
    await new Promise((resolve) => setTimeout(resolve, 500)); // the message would come a moment later
    expect(log).not.toHaveBeenCalled();
    log.mockRestore();
  });
});
