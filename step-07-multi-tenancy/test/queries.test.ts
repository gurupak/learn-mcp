import { env, withEnv } from "cloudflare:workers";
import { Client } from "pg";
import { beforeAll, describe, expect, it } from "vitest";
import { COMPARISON_NAMES, compareDesigns } from "../src/compare";
import { createOrder } from "../src/create-order";
import { listOrders } from "../src/orders";
import { answerQuestion, QUESTION_NAMES } from "../src/questions";
import { GROUP_NAMES, summarizeSales } from "../src/summary";
import { addOneSale } from "./two-companies";

// The query check: run each query twice, with row-level security on and with it off.
// Off, only the "org_id = $1" inside the query keeps the companies apart. So if somebody
// forgets it, the two answers differ. The data matrix can't see that mistake, because
// row-level security hides the other company's rows.
const caller = { userId: "query-check", orgId: "query-check-company", role: "admin", tier: "shared" as const };
const from = "2000-01-01";
const to = "2099-12-31";

// Both databases also hold the demo company, so there is something to leak.
beforeAll(async () => {
  for (const url of [env.OWNER_DATABASE_URL, env.OPEN_OWNER_DATABASE_URL]) {
    const db = new Client({ connectionString: url });
    db.on("error", () => {}); // closing reports "socket closed", which is not a problem
    await db.connect();
    await addOneSale(db, caller.orgId);
    await db.end();
  }
});

type Query = [name: string, run: () => Promise<unknown>];
const QUERIES: Query[] = [
  ["list_orders", () => listOrders(caller, { from, to, limit: 50 })],
  ...GROUP_NAMES.map((group): Query => [`get_sales_summary ${group}`, () => summarizeSales(caller, group, from, to, 50)]),
  ...QUESTION_NAMES.map((question): Query => [`answer_business_question ${question}`, () => answerQuestion(caller, question, from, to, 50)]),
  ...COMPARISON_NAMES.map((name): Query => [`compare_designs ${name}`, () => compareDesigns(caller, name)]),
];

// Runs our code on the open copy instead of the normal database.
const withoutRowSecurity = <T>(work: () => Promise<T>) => withEnv({ ...env, HYPERDRIVE: env.OPEN_HYPERDRIVE }, work) as Promise<T>;

describe("step 07 query check", () => {
  it("really has row-level security off: a query with no filter sees every company", async () => {
    const db = new Client({ connectionString: env.OPEN_HYPERDRIVE.connectionString });
    db.on("error", () => {});
    await db.connect();
    const { rows } = await db.query("SELECT DISTINCT org_id FROM orders ORDER BY org_id");
    await db.end();
    expect(rows).toEqual([{ org_id: "demo-company" }, { org_id: caller.orgId }]);
  });

  it.each(QUERIES)("%s gives the same answer with row-level security off", async (_name, query) => {
    const [on, off] = await Promise.all([query(), withoutRowSecurity(query)]);
    expect(off).toEqual(on);
  });

  it("create_order finds only the company's own customers, products and prices", async () => {
    const order = (customer: string, product: string) =>
      withoutRowSecurity(() => createOrder(caller, { customer, items: [{ product, quantity: 1 }] }));
    await expect(order("Ali Traders", "Football")).rejects.toThrow("no customer");
    await expect(order("Bilal Shop", "Sugar 5kg")).rejects.toThrow("Not in the price list");
    expect((await order("Bilal Shop", "Football")).items).toEqual([{ product: "Football", quantity: 1, unit_price: 1500 }]);
  });
});
