import { z } from "zod";
import { forTenant } from "./db";
import type { TenantContext } from "./tenant";

export const orderSchema = z.object({
  order_id: z.number(),
  order_date: z.string(),
  customer: z.string(),
  items: z.string(), // e.g. "Sugar 5kg x 20, Turmeric 200g x 15"
  total: z.number(),
});

export type OrderFilters = { from: string; to: string; customer?: string; product?: string; limit: number };

// The cursor is a bookmark: the date and number of the last order on the page, like "2026-11-20_1094".
// It says where to go on, never whose orders to show, so changing it gives nobody more rights.
export const cursorSchema = z.string().regex(/^\d{4}-\d\d-\d\d_\d{1,9}$/).refine((cursor) => z.iso.date().safeParse(cursor.split("_")[0]).success);

// Newest first. The order number decides between two orders of the same day, so the
// sequence is always the same and no order is skipped or shown twice.
const LIST_ORDERS = `
  SELECT o.order_id, o.order_date::text AS order_date, c.name AS customer,
         string_agg(p.name || ' x ' || i.quantity, ', ' ORDER BY p.name) AS items,
         sum(i.quantity * i.unit_price)::float8 AS total
  FROM orders      AS o
  JOIN customers   AS c ON c.org_id = o.org_id AND c.customer_id = o.customer_id
  JOIN order_items AS i ON i.org_id = o.org_id AND i.order_id    = o.order_id
  JOIN products    AS p ON p.org_id = i.org_id AND p.product_id  = i.product_id
  WHERE o.org_id = $1
    AND o.order_date BETWEEN $2::date AND $3::date
    -- A filter that is left out is NULL, and then it lets every order through.
    AND ($4::text IS NULL OR strpos(lower(c.name), lower($4)) > 0)
    -- Continue after the bookmark: only orders that come later in the list.
    AND ($6::date IS NULL OR (o.order_date, o.order_id) < ($6::date, $7::int))
  GROUP BY o.org_id, o.order_id, c.name
  -- Keep the whole order when at least one of its products matches.
  HAVING $5::text IS NULL OR bool_or(strpos(lower(p.name), lower($5)) > 0)
  ORDER BY o.order_date DESC, o.order_id DESC
  LIMIT $8`;

export async function listOrders(tenant: TenantContext, { from, to, customer, product, limit }: OrderFilters, cursor?: string) {
  const [afterDate, afterId] = cursor?.split("_") ?? [];
  const { rows } = await forTenant(tenant, (db) =>
    // Ask for one order more than we show, to know whether there is a next page.
    db.query<z.infer<typeof orderSchema>>(LIST_ORDERS, [tenant.orgId, from, to, customer, product, afterDate, afterId, limit + 1]),
  );
  const orders = rows.slice(0, limit);
  const last = orders.at(-1);
  const nextCursor = rows.length > limit && last ? `${last.order_date}_${last.order_id}` : null;
  return { orders, nextCursor };
}
