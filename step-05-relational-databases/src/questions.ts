import { z } from "zod";
import { withDatabase } from "./db";
import type { Caller } from "./identity";

// Every question reads from this one list of sales. It is the ONLY place that joins the
// tables, and it keeps just one company ($1) and one period ($2 to $3).
// Each $ is a parameter: Postgres receives the value separately, so it can never become SQL.
const SALES = `
  WITH sales AS (
    SELECT o.order_id, o.order_date, c.name AS customer, c.city, p.name AS product,
           cat.name AS category, i.quantity, i.unit_price, i.quantity * i.unit_price AS amount
    FROM order_items AS i
    JOIN orders      AS o   ON o.org_id   = i.org_id AND o.order_id      = i.order_id
    JOIN customers   AS c   ON c.org_id   = o.org_id AND c.customer_id   = o.customer_id
    JOIN products    AS p   ON p.org_id   = i.org_id AND p.product_id    = i.product_id
    JOIN categories  AS cat ON cat.org_id = p.org_id AND cat.category_id = p.category_id
    WHERE i.org_id = $1 AND o.order_date BETWEEN $2::date AND $3::date
  )`;

// The ten questions. The model picks a name; it never sees or writes this SQL.
// ::float8 and ::int send plain numbers (Postgres would send exact numbers as text).
const QUESTIONS = {
  monthly_revenue: `
    SELECT to_char(order_date, 'YYYY-MM') AS month, sum(amount)::float8 AS revenue
    FROM sales GROUP BY month ORDER BY month`,

  top_products: `
    SELECT product, sum(quantity)::int AS units_sold, sum(amount)::float8 AS revenue
    FROM sales GROUP BY product ORDER BY revenue DESC, product`,

  best_customers: `
    SELECT customer, city, count(DISTINCT order_id)::int AS orders, sum(amount)::float8 AS revenue
    FROM sales GROUP BY customer, city ORDER BY revenue DESC, customer`,

  revenue_by_category: `
    SELECT category, sum(amount)::float8 AS revenue
    FROM sales GROUP BY category ORDER BY revenue DESC, category`,

  revenue_by_city: `
    SELECT city, count(DISTINCT customer)::int AS customers, sum(amount)::float8 AS revenue
    FROM sales GROUP BY city ORDER BY revenue DESC, city`,

  average_order_value: `
    SELECT count(DISTINCT order_id)::int AS orders,
           round(sum(amount) / count(DISTINCT order_id), 2)::float8 AS average_order_value
    FROM sales HAVING count(*) > 0`,

  recent_orders: `
    SELECT order_id, order_date::text AS order_date, customer, sum(amount)::float8 AS total
    FROM sales GROUP BY order_id, order_date, customer ORDER BY sales.order_date DESC, order_id DESC`,

  // Bought before, but not in the last 60 days of the period.
  quiet_customers: `
    SELECT customer, max(order_date)::text AS last_order
    FROM sales GROUP BY customer
    HAVING max(order_date) < least($3::date, current_date) - 60 ORDER BY last_order`,

  // Sold at more than one price: possible only because each order line keeps its own price.
  price_changes: `
    SELECT product, min(unit_price)::float8 AS lowest_price, max(unit_price)::float8 AS highest_price
    FROM sales GROUP BY product HAVING count(DISTINCT unit_price) > 1 ORDER BY product`,

  // Today's prices. It reads products directly, so it needs its own company filter.
  product_prices: `
    SELECT name AS product, current_price::float8 AS current_price
    FROM products WHERE org_id = $1 ORDER BY current_price DESC, name`,
};

export type Question = keyof typeof QUESTIONS;
export const QUESTION_NAMES = Object.keys(QUESTIONS) as [Question, ...Question[]];

export const rowSchema = z.record(z.string(), z.union([z.string(), z.number()]));

export async function answerQuestion(caller: Caller, question: Question, from: string, to: string, limit: number) {
  const { rows } = await withDatabase((db) =>
    // Ask for one row more than we show, to know whether there are more.
    db.query(`${SALES} ${QUESTIONS[question]} LIMIT $4`, [caller.orgId, from, to, limit + 1]),
  );
  return { rows: rows.slice(0, limit) as z.infer<typeof rowSchema>[], hasMore: rows.length > limit };
}
