import { env } from "cloudflare:workers";
import { Client } from "pg";
import { beforeAll, describe, expect, it } from "vitest";
import { ask, useTool } from "./ask";
import { addOneSale, type Person, twoCompanies } from "./two-companies";

let aisha: Person; // her company is shared
let bilal: Person; // his company becomes the enterprise company
let bilalsCompany: string;

// Counts a company's orders directly in one database, without the Worker.
async function ordersIn(ownerUrl: string, company: string): Promise<number> {
  const db = new Client({ connectionString: ownerUrl });
  db.on("error", () => {}); // closing reports "socket closed", which is not a problem
  await db.connect();
  await db.query("SELECT set_config('app.tenant_id', $1, false)", [company]);
  const { rows } = await db.query("SELECT count(*)::int AS n FROM orders WHERE org_id = $1", [company]);
  await db.end();
  return rows[0].n;
}

beforeAll(async () => {
  ({ aisha, bilal, bilalsCompany } = await twoCompanies()); // each has sales in the SHARED database

  // Bilal's company signs the enterprise contract, and its own database gets one customer and order.
  await env.AUTH_DB.prepare("INSERT INTO tenant (orgId, tier, database) VALUES (?, 'enterprise', 'HYPERDRIVE_ENTERPRISE')").bind(bilalsCompany).run();
  const db = new Client({ connectionString: env.ENTERPRISE_OWNER_DATABASE_URL });
  db.on("error", () => {});
  await db.connect();
  await addOneSale(db, bilalsCompany);
  await db.query("UPDATE customers SET name = 'Retail HQ' WHERE org_id = $1", [bilalsCompany]); // so we can tell the two apart
  await db.end();
});

describe("step 07 tenant router", () => {
  it("reads an enterprise company's orders from its own database", async () => {
    const { orders } = (await useTool(bilal, "list_orders")).structuredContent;
    expect(orders.map((o: { customer: string }) => o.customer)).toEqual(["Retail HQ"]); // the shared one says "Bilal Shop"
  });

  it("keeps a shared company in the shared database", async () => {
    const { orders } = (await useTool(aisha, "list_orders")).structuredContent;
    expect(orders).toHaveLength(10);
  });

  it("writes an enterprise company's order to its own database only", async () => {
    const sharedBefore = await ordersIn(env.OWNER_DATABASE_URL, bilalsCompany);
    const result = await useTool(bilal, "create_order", { customer: "Retail HQ", items: [{ product: "Football", quantity: 3 }], order_date: "2026-12-20" });
    expect(result.isError).toBeUndefined();
    expect(await ordersIn(env.ENTERPRISE_OWNER_DATABASE_URL, bilalsCompany)).toBe(2);
    expect(await ordersIn(env.OWNER_DATABASE_URL, bilalsCompany)).toBe(sharedBefore);
  });

  it("shows both companies the same tools, and says nothing about tiers", async () => {
    const tools = async (person: Person) => JSON.stringify((await ask(person, "tools/list")).result.tools);
    expect(await tools(bilal)).toBe(await tools(aisha));
    expect(await tools(bilal)).not.toMatch(/enterprise|dedicated|hyperdrive/i);
  });

  it("refuses, and never uses the shared database, when the company's own one isn't connected", async () => {
    // "HYPERDRIVE" is the shared database, so it must not count as somebody's own one either.
    for (const wrong of ["HYPERDRIVE_FORGOTTEN", "HYPERDRIVE"]) {
      await env.AUTH_DB.prepare("UPDATE tenant SET database = ? WHERE orgId = ?").bind(wrong, bilalsCompany).run();
      const before = await ordersIn(env.OWNER_DATABASE_URL, bilalsCompany);
      const read = await useTool(bilal, "list_orders");
      const write = await useTool(bilal, "create_order", { customer: "Bilal Shop", items: [{ product: "Football", quantity: 1 }], order_date: "2026-12-20" });
      for (const result of [read, write]) {
        expect(result.isError).toBe(true);
        expect(result.content[0].text).toContain("isn't connected yet");
        expect(result.content[0].text).not.toContain(wrong); // no internal names for the model
      }
      expect(await ordersIn(env.OWNER_DATABASE_URL, bilalsCompany)).toBe(before);
    }
  });

  it("can't even be saved as enterprise without a database name", async () => {
    await expect(env.AUTH_DB.prepare("UPDATE tenant SET database = NULL WHERE orgId = ?").bind(bilalsCompany).run()).rejects.toThrow("CHECK");
  });
});
