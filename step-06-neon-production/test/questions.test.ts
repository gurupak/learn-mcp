import { env } from "cloudflare:workers";
import { Client } from "pg";
import { beforeAll, describe, expect, it } from "vitest";
import copyDemo from "../db/copy_demo_company.sql?raw";
import { QUESTION_NAMES } from "../src/questions";
import { useTool } from "./ask";
import { connect, createTables } from "./sign-in";

type Person = Awaited<ReturnType<typeof connect>>;
let aisha: Person; // her company has the demo sales
let bilal: Person; // his company has one sale of its own

beforeAll(async () => {
  await createTables();
  aisha = await connect("aisha");
  bilal = await connect("bilal");
  const companyOf = async (person: Person) =>
    (await env.AUTH_DB.prepare("SELECT organizationId FROM member WHERE userId = ?").bind(person.userId).first<string>("organizationId"))!;

  // The connector may not add customers or products, so the owner adds the test data.
  const db = new Client({ connectionString: env.OWNER_DATABASE_URL });
  db.on("error", (error) => console.error("Test connection:", error.message));
  await db.connect();
  const statements = copyDemo.replace(/--.*/g, "").split(";").map((sql) => sql.trim()).filter(Boolean);
  for (const sql of statements) await db.query(sql, [await companyOf(aisha)]);

  const org = await companyOf(bilal);
  await db.query("INSERT INTO customers VALUES ($1, 1, 'Bilal Shop', 'shop@bilal.example', 'Sialkot')", [org]);
  await db.query("INSERT INTO categories VALUES ($1, 1, 'Sports')", [org]);
  await db.query("INSERT INTO products VALUES ($1, 1, 1, 'Football', 1500)", [org]);
  await db.query("INSERT INTO orders VALUES ($1, 1, 1, '2026-12-01')", [org]);
  await db.query("INSERT INTO order_items VALUES ($1, 1, 1, 2, 1500)", [org]);
  await db.end();
});

const ask = async (person: Person, question: string, more: object = {}) =>
  useTool(person, "answer_business_question", { question, ...more });

describe("step 06 answer_business_question", () => {
  // These numbers were added up from the spreadsheet itself, not with the tool's SQL.
  it("gives the same totals as the spreadsheet", async () => {
    const { rows } = (await ask(aisha, "monthly_revenue")).structuredContent;
    expect(rows).toHaveLength(12);
    expect(rows.reduce((sum: number, row: { revenue: number }) => sum + row.revenue, 0)).toBe(1_866_360);

    const products = (await ask(aisha, "top_products")).structuredContent.rows;
    expect(products.find((row: { product: string }) => row.product === "Sugar 5kg").units_sold).toBe(207);
  });

  it.each(QUESTION_NAMES)("%s never shows another company's data", async (question) => {
    const result = await ask(bilal, question, { limit: 50 });
    expect(result.isError).toBeUndefined();
    const text = JSON.stringify(result.structuredContent.rows);
    expect(text).not.toMatch(/Ali Traders|Lahore|Karachi|Basmati|Sugar|Grains|Quetta/);
    if (question === "monthly_revenue") expect(text).toBe('[{"month":"2026-12","revenue":3000}]');
  });

  it("uses the dates, and says so when nothing was sold", async () => {
    const { rows } = (await ask(aisha, "monthly_revenue", { from: "2026-03-01", to: "2026-04-30" })).structuredContent;
    expect(rows.map((row: { month: string }) => row.month)).toEqual(["2026-03", "2026-04"]);

    const empty = await ask(aisha, "monthly_revenue", { from: "2020-01-01", to: "2020-12-31" });
    expect(empty.isError).toBeUndefined();
    expect(empty.content[0].text).toContain("found nothing");
  });

  it("refuses SQL, made-up questions and dates in the wrong order", async () => {
    expect((await ask(aisha, "SELECT * FROM customers")).isError).toBe(true);
    expect((await ask(aisha, "top_products", { from: "2026-01-01'; DROP TABLE orders; --" })).isError).toBe(true);
    expect((await ask(aisha, "top_products", { from: "2026-05-01", to: "2026-04-01" })).content[0].text).toContain("Swap them");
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
