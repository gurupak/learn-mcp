import { beforeAll, describe, expect, it } from "vitest";
import { QUESTION_NAMES } from "../src/questions";
import { useTool } from "./ask";
import { type Person, twoCompanies } from "./two-companies";

let aisha: Person; // her company has the demo sales
let bilal: Person; // his company has one sale of its own

beforeAll(async () => {
  ({ aisha, bilal } = await twoCompanies());
});

const ask = async (person: Person, question: string, more: object = {}) =>
  useTool(person, "answer_business_question", { question, ...more });

describe("step 06 answer_business_question", () => {
  it.each(QUESTION_NAMES)("%s never shows another company's data", async (question) => {
    const result = await ask(bilal, question, { limit: 50 });
    expect(result.isError).toBeUndefined();
    const text = JSON.stringify(result.structuredContent.rows);
    expect(text).not.toMatch(/Ali Traders|Lahore|Karachi|Basmati|Sugar|Grains|Quetta/);
    if (question === "revenue_by_category") expect(text).toBe('[{"category":"Sports","revenue":3000}]');
  });

  it("uses the dates, and says so when nothing was sold", async () => {
    const { rows } = (await ask(aisha, "recent_orders", { from: "2026-03-01", to: "2026-04-30", limit: 50 })).structuredContent;
    expect(rows.length).toBeGreaterThan(0);
    for (const row of rows) expect(row.order_date).toMatch(/^2026-0[34]/);

    const empty = await ask(aisha, "recent_orders", { from: "2020-01-01", to: "2020-12-31" });
    expect(empty.isError).toBeUndefined();
    expect(empty.content[0].text).toContain("found nothing");
  });

  it("refuses SQL, made-up questions and dates in the wrong order", async () => {
    expect((await ask(aisha, "SELECT * FROM customers")).isError).toBe(true);
    expect((await ask(aisha, "recent_orders", { from: "2026-01-01'; DROP TABLE orders; --" })).isError).toBe(true);
    expect((await ask(aisha, "recent_orders", { from: "2026-05-01", to: "2026-04-01" })).content[0].text).toContain("Swap them");
  });
});

describe("step 06 compare_designs", () => {
  it("shows where the spreadsheet is wrong", async () => {
    const units = await useTool(aisha, "compare_designs", { question: "units_sold" });
    // Rows 57 and 119 hold two products each, so the sheet misses 20 + 10 bags of sugar.
    expect(units.structuredContent.answers).toContainEqual({ name: "Sugar 5kg", spreadsheet: "177", tables: "207", same: false });

    const city = await useTool(aisha, "compare_designs", { question: "customer_city" });
    expect(city.structuredContent.answers.filter((a: { same: boolean }) => !a.same)).toEqual([
      { name: "Ali Traders", spreadsheet: "Karachi and Lahore", tables: "Karachi", same: false },
    ]);
    expect(city.content[0].text).toContain("Update anomaly");
  });

  it.each(["units_sold", "customer_city"])("%s never shows another company's data", async (question) => {
    const result = await useTool(bilal, "compare_designs", { question });
    expect(result.isError).toBeUndefined();
    expect(result.structuredContent.answers).toHaveLength(1); // only Bilal's own product or customer
    expect(result.structuredContent.problems).toEqual([]);
  });
});
