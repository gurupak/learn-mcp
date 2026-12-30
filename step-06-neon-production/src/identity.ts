// Who is calling? Every tool can trust these three values, because none of
// them comes from the model.
export type Caller = {
  userId: string; // from the verified token
  orgId: string; // from the verified token: the company chosen when connecting
  role: string; // from D1, looked up on every request
};

// `claims` is the content of a token that has ALREADY been checked.
// Returns null when the person doesn't belong to that company (any more).
export async function findCaller(claims: Record<string, unknown>, db: D1Database): Promise<Caller | null> {
  const { sub: userId, org_id: orgId } = claims; // "sub" (subject) is the standard name for the user's ID
  if (typeof userId !== "string" || typeof orgId !== "string") return null;

  // Asking D1 each time means a removed or demoted person loses access on
  // their next call, even if their token is still valid.
  // The ? marks are filled in by bind(), so a value can never become SQL.
  const member = await db
    .prepare("SELECT role FROM member WHERE userId = ? AND organizationId = ?")
    .bind(userId, orgId)
    .first<{ role: string }>();

  return member && { userId, orgId, role: member.role };
}

// The people in the caller's own company. JOIN connects each membership row to
// the person it belongs to; WHERE keeps only this company.
export async function listMembers(caller: Caller, db: D1Database) {
  const { results } = await db
    .prepare(
      `SELECT user.name, user.email, member.role
       FROM member JOIN user ON user.id = member.userId
       WHERE member.organizationId = ?
       ORDER BY user.name LIMIT 100`,
    )
    .bind(caller.orgId)
    .all<{ name: string; email: string; role: string }>();
  return results;
}
