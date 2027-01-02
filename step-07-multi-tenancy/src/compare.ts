import { z } from "zod";
import { forTenant } from "./db";
import type { TenantContext } from "./tenant";

// The same question, asked once of the old spreadsheet and once of the five tables.
// Every part keeps only the caller's company ($1), on both sides.
const COMPARISONS = {
  // The sheet can only add up rows with one number in the cell: '15, 20' is text, not a number.
  units_sold: `
    WITH sheet AS (
      SELECT product_name AS name, sum(quantity::int) AS answer
      FROM staging.flat_sales WHERE org_id = $1 AND quantity NOT LIKE '%,%' GROUP BY product_name
    ), design AS (
      SELECT p.name, sum(i.quantity) AS answer
      FROM order_items AS i JOIN products AS p ON p.org_id = i.org_id AND p.product_id = i.product_id
      WHERE i.org_id = $1 GROUP BY p.name
    )`,

  // The sheet repeats the city on every row, so one customer can have several.
  customer_city: `
    WITH sheet AS (
      SELECT customer_name AS name, string_agg(DISTINCT customer_city, ' and ') AS answer
      FROM staging.flat_sales WHERE org_id = $1 GROUP BY customer_name
    ), design AS (
      SELECT name, city AS answer FROM customers WHERE org_id = $1
    )`,
};

// Puts the two answers side by side. FULL JOIN also keeps a name that only one side has.
const SIDE_BY_SIDE = `
  SELECT name, sheet.answer::text AS spreadsheet, design.answer::text AS tables
  FROM sheet FULL JOIN design USING (name) ORDER BY name`;

// The three problems of a flat sheet, looked up in the real rows.
const PROBLEMS = `
  SELECT
    (SELECT count(*)::int FROM staging.flat_sales WHERE org_id = $1) AS sheet_rows,
    (SELECT count(*)::int FROM staging.flat_sales WHERE org_id = $1 AND product_name LIKE '%,%') AS list_rows,
    ARRAY(SELECT customer_name FROM staging.flat_sales WHERE org_id = $1
          GROUP BY customer_name HAVING count(DISTINCT customer_city) > 1 ORDER BY 1) AS several_cities,
    ARRAY(SELECT customer_name FROM staging.flat_sales WHERE org_id = $1
          GROUP BY customer_name HAVING count(DISTINCT order_no) = 1 ORDER BY 1) AS one_order`;

type Comparison = keyof typeof COMPARISONS;
export const COMPARISON_NAMES = Object.keys(COMPARISONS) as [Comparison, ...Comparison[]];

export const comparisonSchema = z.object({
  answers: z.array(z.object({ name: z.string(), spreadsheet: z.string().nullable(), tables: z.string().nullable(), same: z.boolean() })),
  problems: z.array(z.string()),
});

export async function compareDesigns(tenant: TenantContext, question: Comparison): Promise<z.infer<typeof comparisonSchema>> {
  return forTenant(tenant, async (db) => {
    const { rows } = await db.query(COMPARISONS[question] + SIDE_BY_SIDE, [tenant.orgId]);
    const found = (await db.query(PROBLEMS, [tenant.orgId])).rows[0];

    const problems: string[] = [];
    if (found.list_rows > 0)
      problems.push(`Several values in one cell: ${found.list_rows} of ${found.sheet_rows} sheet rows hold more than one product, so they are missed when the sheet is added up. The tables have one row per product.`);
    if (found.several_cities.length > 0)
      problems.push(`Update anomaly: the sheet repeats the city on every row, and not every row was changed when it changed. More than one city: ${found.several_cities.join(", ")}. The tables store each customer's city once.`);
    if (found.one_order.length > 0)
      problems.push(`Delete anomaly: these customers have a single order, so deleting it from the sheet deletes everything known about them: ${found.one_order.join(", ")}. The tables keep customers apart from orders.`);
    if (found.sheet_rows > 0)
      problems.push("Insert anomaly: the sheet can't hold a customer who hasn't ordered yet, because every row needs an order. The customers table can.");

    return { answers: rows.map((row) => ({ ...row, same: row.spreadsheet === row.tables })), problems };
  });
}
