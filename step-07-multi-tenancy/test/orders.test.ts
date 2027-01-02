import { beforeAll, describe, expect, it } from "vitest";
import { useTool } from "./ask";
import { type Person, twoCompanies } from "./two-companies";

let aisha: Person;
let bilal: Person;
beforeAll(async () => {
  ({ aisha, bilal } = await twoCompanies());
});

type Order = { order_id: number; order_date: string; customer: string; items: string; total: number };
const list = async (person: Person, args: object = {}) => useTool(person, "list_orders", { ...args });
const summary = async (person: Person, args: object) => useTool(person, "get_sales_summary", { ...args });

describe("step 07 list_orders", () => {
  it("pages through all 105 orders with none skipped or repeated", async () => {
    const seen: Order[] = [];
    let pages = 0;
    let cursor: string | undefined;
    do {
      const { orders, nextCursor } = (await list(aisha, { cursor, limit: 25 })).structuredContent;
      seen.push(...orders);
      cursor = nextCursor ?? undefined;
      pages++;
    } while (cursor);

    expect(pages).toBe(5); // four pages of 25, and one of 5
    expect(new Set(seen.map((order) => order.order_id)).size).toBe(105);
    // 1,866,360 was added up from the spreadsheet itself, not with the tool's SQL.
    expect(seen.reduce((sum, order) => sum + order.total, 0)).toBe(1_866_360);
    const dates = seen.map((order) => order.order_date);
    expect(dates).toEqual(dates.toSorted().reverse()); // newest first
  });

  it("filters by customer, product and dates", async () => {
    const { orders } = (await list(aisha, { customer: "ali traders", product: "sugar", from: "2026-01-01", to: "2026-12-31", limit: 50 })).structuredContent;
    expect(orders.length).toBeGreaterThan(0);
    for (const order of orders) {
      expect(order.customer).toBe("Ali Traders");
      expect(order.items).toContain("Sugar 5kg");
    }
    const none = await list(aisha, { customer: "100%" }); // % is an ordinary letter here, not "anything"
    expect(none.isError).toBeUndefined();
    expect(none.content[0].text).toContain("No orders match");
  });

  it("shows another company nothing, even with a cursor from Aisha's list", async () => {
    const { orders: firstPage, nextCursor } = (await list(aisha)).structuredContent;
    expect(firstPage).toHaveLength(10); // the size of a page when nobody asks for another
    const { orders } = (await list(bilal, { cursor: nextCursor })).structuredContent;
    expect(orders.every((order: Order) => order.customer === "Bilal Shop")).toBe(true);
    expect((await list(bilal)).structuredContent.orders).toHaveLength(1);
  });

  it.each(["hello", "2026-99-99_5", "2026-01-01_1; DROP TABLE orders"])("explains a bad cursor: %s", async (cursor) => {
    const result = await list(aisha, { cursor });
    expect(result.isError).toBe(true);
    expect(result.content[0].text).toMatch(/cursor/);
  });
});

describe("step 07 get_sales_summary", () => {
  it.each(["month", "product", "customer"])("by %s adds up to the spreadsheet's total", async (group_by) => {
    const { rows, totalRevenue } = (await summary(aisha, { group_by, limit: 50 })).structuredContent;
    expect(totalRevenue).toBe(1_866_360);
    expect(rows.reduce((sum: number, row: { revenue: number }) => sum + row.revenue, 0)).toBe(1_866_360);
    if (group_by === "product") expect(rows.find((row: { name: string }) => row.name === "Sugar 5kg").units).toBe(207);
  });

  it("keeps the full total when the limit cuts rows off", async () => {
    const { rows, totalRevenue, hasMore } = (await summary(aisha, { group_by: "product", limit: 1 })).structuredContent;
    expect(rows).toHaveLength(1);
    expect(hasMore).toBe(true);
    expect(totalRevenue).toBe(1_866_360);
  });

  it.each(["month", "product", "customer"])("by %s never shows another company's data", async (group_by) => {
    const { rows, totalRevenue } = (await summary(bilal, { group_by })).structuredContent;
    expect(rows).toHaveLength(1);
    expect(totalRevenue).toBe(3000);
  });
});
