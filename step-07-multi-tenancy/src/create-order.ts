import { z } from "zod";
import { forTenant } from "./db";
import type { TenantContext } from "./tenant";

// What the model may send. There is no company and no price here, and strictObject
// refuses anything extra, so a price can't slip in unnoticed.
export const newOrderSchema = z.strictObject({
  customer: z.string().trim().min(1).max(200).describe("The customer's full name, or their email if two customers share a name"),
  items: z
    .array(
      z.strictObject({
        product: z.string().trim().min(1).max(200).describe("The product's full name, like 'Sugar 5kg'"),
        quantity: z.number().int().min(1).max(10_000).describe("How many units"),
      }),
    )
    .min(1)
    .max(50)
    .describe("The products in this order, each product once"),
  order_date: z.iso.date().optional().describe("The day of the sale, like 2026-12-31. Always send it. If the user names no day, send today's date in the user's own time zone."),
});

export const createdOrderSchema = z.object({
  order_id: z.number(),
  order_date: z.string(),
  customer: z.string(),
  items: z.array(z.object({ product: z.string(), quantity: z.number(), unit_price: z.number() })),
  total: z.number(),
});

// Something the user can fix, such as a wrong name. Its message is safe to show.
export class OrderProblem extends Error {}

export async function createOrder(tenant: TenantContext, order: z.infer<typeof newOrderSchema>): Promise<z.infer<typeof createdOrderSchema>> {
  const names = order.items.map((item) => item.product.toLowerCase());
  if (new Set(names).size < names.length) throw new OrderProblem("A product is listed twice. List it once, with the full quantity.");

  // Everything below is one transaction: any error undoes all of it.
  return forTenant(tenant, async (db) => {
    // 1. Find the customer, in the caller's own company only.
    const customers = await db.query<{ customer_id: number; name: string; email: string }>(
      "SELECT customer_id, name, email FROM customers WHERE org_id = $1 AND lower($2) IN (lower(name), lower(email)) LIMIT 10",
      [tenant.orgId, order.customer],
    );
    if (customers.rows.length === 0) throw new OrderProblem(`There is no customer called "${order.customer}". Check the name with list_orders or get_sales_summary.`);
    if (customers.rows.length > 1) {
      throw new OrderProblem(`Several customers are called "${order.customer}". Use the email: ${customers.rows.map((c) => c.email).join(", ")}.`);
    }
    const customer = customers.rows[0]!;

    // 2. Find the products.
    const { rows: products } = await db.query<{ product_id: number; name: string }>(
      "SELECT product_id, name FROM products WHERE org_id = $1 AND lower(name) = ANY($2)",
      [tenant.orgId, names],
    );
    const lines = order.items.map((item) => ({ ...item, found: products.find((p) => p.name.toLowerCase() === item.product.toLowerCase()) }));
    const missing = lines.filter((line) => !line.found).map((line) => `"${line.product}"`);
    if (missing.length > 0) {
      throw new OrderProblem(`Not in the price list: ${missing.join(", ")}. See the products with answer_business_question, question product_prices.`);
    }

    // 3. Save the order. Postgres gives it the next number.
    const saved = await db.query<{ order_id: number; order_date: string }>(
      `INSERT INTO orders (org_id, customer_id, order_date) VALUES ($1, $2, coalesce($3::date, current_date))
       RETURNING order_id, order_date::text AS order_date`,
      [tenant.orgId, customer.customer_id, order.order_date],
    );
    const { order_id, order_date } = saved.rows[0]!;

    // 4. Save its lines. SELECT copies each price from products, so it never passes through the model.
    const items = await db.query<{ product_id: number; unit_price: number }>(
      `INSERT INTO order_items (org_id, order_id, product_id, quantity, unit_price)
       SELECT p.org_id, $2, p.product_id, line.quantity, p.current_price
       FROM unnest($3::int[], $4::int[]) AS line (product_id, quantity)
       JOIN products AS p ON p.org_id = $1 AND p.product_id = line.product_id
       RETURNING product_id, unit_price::float8 AS unit_price`,
      [tenant.orgId, order_id, lines.map((line) => line.found!.product_id), lines.map((line) => line.quantity)],
    );
    const priceOf = new Map(items.rows.map((row) => [row.product_id, row.unit_price]));

    const savedItems = lines.map(({ found, quantity }) => ({ product: found!.name, quantity, unit_price: priceOf.get(found!.product_id)! }));
    const total = savedItems.reduce((sum, item) => sum + item.quantity * item.unit_price, 0);
    return { order_id, order_date, customer: customer.name, items: savedItems, total: Math.round(total * 100) / 100 };
  }, "READ WRITE");
}
