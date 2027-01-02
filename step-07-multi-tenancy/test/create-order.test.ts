import { env } from "cloudflare:workers";
import { beforeAll, describe, expect, it } from "vitest";
import { createOrder } from "../src/create-order";
import { useTool } from "./ask";
import { type Person, twoCompanies } from "./two-companies";

let aisha: Person;
let bilal: Person;
beforeAll(async () => {
  ({ aisha, bilal } = await twoCompanies());
});

const create = async (person: Person, order: object) => useTool(person, "create_order", { ...order });
const newest = async (person: Person) => (await useTool(person, "list_orders", { limit: 1 })).structuredContent.orders[0];

describe("step 07 create_order", () => {
  it("saves the order and its lines at the price-list price", async () => {
    const result = await create(aisha, {
      customer: "ali traders", // capital letters don't matter
      items: [{ product: "Sugar 5kg", quantity: 5 }, { product: "Black Tea 500g", quantity: 2 }],
      order_date: "2027-01-01",
    });
    expect(result.isError).toBeUndefined();
    const order = result.structuredContent;
    expect(order.customer).toBe("Ali Traders");
    expect(order.items[1]).toEqual({ product: "Black Tea 500g", quantity: 2, unit_price: 1150 });
    expect(order.total).toBe(order.items[0].unit_price * 5 + 1150 * 2);

    // Read it back with another tool: it is really in the database.
    expect(await newest(aisha)).toEqual({
      order_id: order.order_id, order_date: "2027-01-01", customer: "Ali Traders", items: "Black Tea 500g x 2, Sugar 5kg x 5", total: order.total,
    });
  });

  it("refuses a price from the chat", async () => {
    const before = await newest(aisha);
    const result = await create(aisha, { customer: "Ali Traders", items: [{ product: "Sugar 5kg", quantity: 5, unit_price: 100 }] });
    expect(result.isError).toBe(true);
    expect(await newest(aisha)).toEqual(before);
  });

  it.each([
    ["an unknown customer", { customer: "Nobody", items: [{ product: "Sugar 5kg", quantity: 1 }] }, "no customer"],
    ["one unknown product", { customer: "Ali Traders", items: [{ product: "Sugar 5kg", quantity: 1 }, { product: "Gold", quantity: 1 }] }, 'Not in the price list: "Gold"'],
    ["a product listed twice", { customer: "Ali Traders", items: [{ product: "Sugar 5kg", quantity: 1 }, { product: "sugar 5kg", quantity: 1 }] }, "listed twice"],
  ])("saves nothing for %s, and says what to fix", async (_name, order, message) => {
    const result = await create(aisha, order);
    expect(result.isError).toBe(true);
    expect(result.content[0].text).toContain("Nothing was saved");
    expect(result.content[0].text).toContain(message);
  });

  it("undoes the order when a line fails halfway", async () => {
    const orgId = (await env.AUTH_DB.prepare("SELECT organizationId FROM member WHERE userId = ?").bind(aisha.userId).first<string>("organizationId"))!;
    const before = await newest(aisha);
    // Called directly, without the tool's checks: the order row is saved first, and then
    // Postgres refuses the line, because a quantity must be more than 0.
    const attempt = createOrder(
      { orgId, userId: aisha.userId, role: "admin", tier: "shared" as const },
      { customer: "Ali Traders", items: [{ product: "Sugar 5kg", quantity: 0 }], order_date: "2028-01-01" },
    );
    await expect(attempt).rejects.toThrow("order_items_quantity_check");
    expect(await newest(aisha)).toEqual(before); // no order from 2028 was left behind
  });

  it("can't use another company's customer or product", async () => {
    const customer = await create(bilal, { customer: "Ali Traders", items: [{ product: "Football", quantity: 1 }] });
    expect(customer.content[0].text).toContain("no customer");
    const product = await create(bilal, { customer: "Bilal Shop", items: [{ product: "Sugar 5kg", quantity: 1 }] });
    expect(product.content[0].text).toContain("Not in the price list");
  });
});
