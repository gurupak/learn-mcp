import { env } from "cloudflare:workers";
import type { TenantContext } from "./tenant";

// The databases that belong to one enterprise company each. To add a company: make its
// database, add its Hyperdrive to cloudflare.config.ts, and add one line here.
const DEDICATED: Record<string, Hyperdrive | undefined> = {
  HYPERDRIVE_ENTERPRISE: env.HYPERDRIVE_ENTERPRISE,
};

// Thrown when an enterprise company's own database isn't connected to this server yet.
export class DatabaseNotReady extends Error {}

// The tenant router: the ONE place that turns a company into a database.
// Only src/db.ts calls it, so no tool ever knows which database it is using.
export async function databaseFor(tenant: TenantContext): Promise<Hyperdrive> {
  if (tenant.tier === "shared") return env.HYPERDRIVE;

  const name = await env.AUTH_DB.prepare("SELECT database FROM tenant WHERE orgId = ?").bind(tenant.orgId).first<string>("database");
  const database = name && DEDICATED[name];
  // Never fall back to the shared database: this company's data must not land there, not even once.
  if (!database) throw new DatabaseNotReady(`No dedicated database for company ${tenant.orgId}`);
  return database;
}
