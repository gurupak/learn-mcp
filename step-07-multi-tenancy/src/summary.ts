import { z } from "zod";
import { forTenant } from "./db";
import type { TenantContext } from "./tenant";
import { SALES } from "./questions";

// What the model may group by, and the SQL we wrote for each choice.
const GROUPS = {
  month: { name: "to_char(order_date, 'YYYY-MM')", order: "name DESC" }, // newest month first
  product: { name: "product", order: "revenue DESC, name" },
  customer: { name: "customer || ' (' || city || ')'", order: "revenue DESC, name" }, // two shops can share a name
};

export type Group = keyof typeof GROUPS;
export const GROUP_NAMES = Object.keys(GROUPS) as [Group, ...Group[]];

export const summaryRowSchema = z.object({ name: z.string(), orders: z.number(), units: z.number(), revenue: z.number() });

// Postgres adds up every sale and sends back only the totals, so the model gets a few rows, not thousands.
export async function summarizeSales(tenant: TenantContext, groupBy: Group, from: string, to: string, limit: number) {
  const { name, order } = GROUPS[groupBy];
  const { rows } = await forTenant(tenant, (db) =>
    db.query<z.infer<typeof summaryRowSchema> & { total: number }>(
      `${SALES}
       SELECT ${name} AS name, count(DISTINCT order_id)::int AS orders, sum(quantity)::int AS units,
              sum(amount)::float8 AS revenue,
              (sum(sum(amount)) OVER ())::float8 AS total -- all groups together, also those the limit cuts off
       FROM sales GROUP BY 1 ORDER BY ${order} LIMIT $4`,
      [tenant.orgId, from, to, limit + 1],
    ),
  );
  return {
    totalRevenue: rows[0]?.total ?? 0,
    rows: rows.slice(0, limit).map(({ total, ...row }) => row),
    hasMore: rows.length > limit,
  };
}
