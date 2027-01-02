import type { TenantContext } from "./tenant";

// The people in the caller's own company. JOIN connects each membership row to
// the person it belongs to; WHERE keeps only this company.
export async function listMembers(tenant: TenantContext, db: D1Database) {
  const { results } = await db
    .prepare(
      `SELECT user.name, user.email, member.role
       FROM member JOIN user ON user.id = member.userId
       WHERE member.organizationId = ?
       ORDER BY user.name LIMIT 100`,
    )
    .bind(tenant.orgId)
    .all<{ name: string; email: string; role: string }>();
  return results;
}
