// The tenant context: who is calling, and for which company. Every tool receives
// it and can trust it, because nothing in it comes from the model.
export type TenantContext = {
  orgId: string; // from the verified token: the company chosen when connecting
  userId: string; // from the verified token
  role: string; // from D1, looked up on every request
  tier: "shared" | "enterprise"; // from D1: how this company's data is kept
};

// `claims` is the content of a token that has ALREADY been checked.
// Returns null when the person doesn't belong to that company (any more).
export async function findTenant(claims: Record<string, unknown>, db: D1Database): Promise<TenantContext | null> {
  const { sub: userId, org_id: orgId } = claims; // "sub" (subject) is the standard name for the user's ID
  if (typeof userId !== "string" || typeof orgId !== "string") return null;

  // Asking D1 each time means a removed or demoted person loses access on
  // their next call, even if their token is still valid.
  // LEFT JOIN keeps the member even when the company has no row in "tenant". COALESCE then says "shared".
  const found = await db
    .prepare(
      `SELECT member.role, COALESCE(tenant.tier, 'shared') AS tier
       FROM member LEFT JOIN tenant ON tenant.orgId = member.organizationId
       WHERE member.userId = ? AND member.organizationId = ?`,
    )
    .bind(userId, orgId)
    .first<Pick<TenantContext, "role" | "tier">>();

  return found && { orgId, userId, ...found };
}

// --- Names and messages that always carry the company ---

// A name for one company's entry in Workers KV, like "org:abc:settings".
// Two companies can never share an entry, because the company is always in front.
export function tenantKey(tenant: TenantContext, ...parts: [string, ...string[]]): string {
  // encodeURIComponent turns ":" inside a part into "%3A", so ("a:b") and ("a", "b") stay different.
  return ["org", tenant.orgId, ...parts.map(encodeURIComponent)].join(":");
}

// The name of one person's Durable Object inside their company (used from step 11).
export function tenantObjectName(tenant: TenantContext): string {
  return `org:${tenant.orgId}:user:${tenant.userId}`;
}

// The label on every piece of background work: queue messages, Workflow runs, tasks and events.
// The role is left out on purpose: whoever does the work later must look it up again.
export type TenantEnvelope = {
  orgId: string;
  userId: string;
  requestId: string; // finds everything that one request started
};

export function tenantEnvelope(tenant: TenantContext, requestId: string): TenantEnvelope {
  return { orgId: tenant.orgId, userId: tenant.userId, requestId };
}
