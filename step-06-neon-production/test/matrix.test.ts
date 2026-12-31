import { env } from "cloudflare:workers";
import { Client } from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { ask, useTool } from "./ask";
import { type Person, twoCompanies } from "./two-companies";

// The data matrix: act as Bilal's company, try every table and every tool,
// and find nothing of Aisha's. It logs in as the connector, like the Worker.
const TABLES = ["customers", "categories", "products", "orders", "order_items", "staging.flat_sales"];

let bilal: Person;
let aishasCompany: string;
let bilalsCompany: string;
let db: Client;
beforeAll(async () => {
  ({ bilal, aishasCompany, bilalsCompany } = await twoCompanies());
  db = new Client({ connectionString: env.HYPERDRIVE.connectionString });
  db.on("error", () => {}); // closing reports "socket closed", which is not a problem
  await db.connect();
});
afterAll(() => db.end());

// Runs one query in a transaction as this company (or as nobody), and undoes it.
async function runAs(company: string | null, sql: string, values: unknown[] = []) {
  await db.query("BEGIN");
  try {
    if (company) await db.query("SELECT set_config('app.tenant_id', $1, true)", [company]);
    return (await db.query(sql, values)).rows;
  } finally {
    await db.query("ROLLBACK");
  }
}

describe("step 06 data matrix: tables", () => {
  // No query here has a WHERE, so only row-level security can keep the rows apart.
  it.each(TABLES)("%s shows each company only its own rows, and nobody else any", async (table) => {
    const companies = `SELECT DISTINCT org_id FROM ${table}`;
    expect(await runAs(aishasCompany, companies)).toEqual([{ org_id: aishasCompany }]);
    const bilals = await runAs(bilalsCompany, companies);
    expect(bilals).toEqual(table === "staging.flat_sales" ? [] : [{ org_id: bilalsCompany }]); // he has no spreadsheet
    expect(await runAs(null, companies)).toEqual([]);
  });

  it.each([
    ["orders", "INSERT INTO orders (org_id, order_id, customer_id, order_date) VALUES ($1, 9001, 1, '2026-12-31')"],
    ["order_items", "INSERT INTO order_items (org_id, order_id, product_id, quantity, unit_price) SELECT $1, 1001, n, 1, 1 FROM generate_series(1, 50) AS n"],
  ])("%s refuses a row written for another company", async (_table, sql) => {
    await expect(runAs(bilalsCompany, sql, [aishasCompany])).rejects.toThrow("row-level security");
    await expect(runAs(null, sql, [aishasCompany])).rejects.toThrow("row-level security");
  });
});

// One or more calls for every tool, and a word from Bilal's own data that must be in the answer.
// That word matters: a query that forgot the company finds nothing at all, and that is a bug too.
const CALLS: Record<string, { args: object; own: string }[]> = {
  describe_schema: [{ args: {}, own: "order_items" }],
  answer_business_question: [{ args: { question: "recent_orders" }, own: "Bilal Shop" }, { args: { question: "product_prices" }, own: "Football" }],
  list_orders: [{ args: { limit: 50 }, own: "Bilal Shop" }],
  get_sales_summary: ["month", "product", "customer"].map((group_by) => ({ args: { group_by }, own: "3000" })),
  compare_designs: [{ args: { question: "units_sold" }, own: "Football" }, { args: { question: "customer_city" }, own: "Sialkot" }],
  create_order: [{ args: { customer: "Bilal Shop", items: [{ product: "Football", quantity: 1 }] }, own: "Football" }],
  list_company_members: [{ args: {}, own: "bilal@example.com" }],
};
const AISHAS = /aisha|Ali Traders|City Grocers|Karachi|Lahore|Islamabad|Quetta|Sugar|Tea|Grains|Drinks/i;

describe("step 06 data matrix: tools", () => {
  it("has a call for every tool, so a new tool can't be forgotten", async () => {
    const { result } = await ask(bilal, "tools/list");
    expect(Object.keys(CALLS).toSorted()).toEqual(result.tools.map((tool: { name: string }) => tool.name).toSorted());
  });

  it.each(Object.entries(CALLS).flatMap(([tool, calls]) => calls.map((call) => ({ tool, ...call }))))(
    "$tool $args shows Bilal's data and nothing of Aisha's",
    async ({ tool, args, own }) => {
      const result = await useTool(bilal, tool, { ...args });
      const text = JSON.stringify(result);
      expect(result.isError, text).toBeUndefined();
      expect(text).toContain(own);
      expect(text).not.toMatch(AISHAS);
    },
  );

  it("says the same about another company's customer as about one that doesn't exist", async () => {
    const order = (customer: string) => useTool(bilal, "create_order", { customer, items: [{ product: "Football", quantity: 1 }] });
    const theirs = (await order("Ali Traders")).content[0].text;
    const nobodys = (await order("Nobody Shop")).content[0].text;
    expect(theirs.replace("Ali Traders", "Nobody Shop")).toBe(nobodys);
  });
});
