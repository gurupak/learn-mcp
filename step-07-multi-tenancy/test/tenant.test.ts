import { env } from "cloudflare:workers";
import { beforeAll, describe, expect, it } from "vitest";
import { findTenant, type TenantContext, tenantEnvelope, tenantKey, tenantObjectName } from "../src/tenant";
import { useTool } from "./ask";
import { connect, createTables } from "./sign-in";

const aisha: TenantContext = { orgId: "org-a", userId: "user-1", role: "admin", tier: "shared" };
const bilal: TenantContext = { orgId: "org-b", userId: "user-2", role: "admin", tier: "shared" };

describe("step 07 tenant names", () => {
  it("puts the company in front of every KV key", () => {
    expect(tenantKey(aisha, "settings")).toBe("org:org-a:settings");
    expect(tenantKey(bilal, "settings")).toBe("org:org-b:settings");
  });

  it("never gives two different entries the same key", () => {
    expect(tenantKey(aisha, "a:b")).not.toBe(tenantKey(aisha, "a", "b"));
  });

  it("names a Durable Object by company and person", () => {
    expect(tenantObjectName(aisha)).toBe("org:org-a:user:user-1");
    // The same person in another company gets another object.
    expect(tenantObjectName({ ...aisha, orgId: "org-b" })).toBe("org:org-b:user:user-1");
  });

  it("labels background work without the role, so it must be looked up again", () => {
    expect(tenantEnvelope(aisha, "request-9")).toEqual({ orgId: "org-a", userId: "user-1", requestId: "request-9" });
  });
});

describe("step 07 tenant context", () => {
  let sana: { userId: string; token: string };
  let orgId: string;
  const claims = () => ({ sub: sana.userId, org_id: orgId });

  beforeAll(async () => {
    await createTables();
    sana = await connect("sana");
    orgId = (await env.AUTH_DB.prepare("SELECT organizationId FROM member WHERE userId = ?").bind(sana.userId).first<string>("organizationId"))!;
  });

  it("is shared until the company has an enterprise contract", async () => {
    expect(await findTenant(claims(), env.AUTH_DB)).toEqual({ orgId, userId: sana.userId, role: "admin", tier: "shared" });

    await env.AUTH_DB.prepare("INSERT INTO tenant (orgId, tier, database) VALUES (?, 'enterprise', 'HYPERDRIVE_ENTERPRISE')").bind(orgId).run();
    expect((await findTenant(claims(), env.AUTH_DB))?.tier).toBe("enterprise");
    await env.AUTH_DB.prepare("DELETE FROM tenant").run();
  });

  it("is empty for a company the person doesn't belong to", async () => {
    await connect("omar");
    const omars = await env.AUTH_DB.prepare("SELECT organizationId FROM member WHERE organizationId <> ?").bind(orgId).first<string>("organizationId");
    expect(omars).toBeTruthy();
    expect(await findTenant({ sub: sana.userId, org_id: omars }, env.AUTH_DB)).toBeNull();
    expect(await findTenant({ sub: sana.userId }, env.AUTH_DB)).toBeNull(); // a token with no company
  });

  it("ignores a company that the model adds to a tool call", async () => {
    await connect("zara");
    const other = await env.AUTH_DB.prepare("SELECT organizationId FROM member JOIN user ON user.id = userId WHERE user.name = 'zara'").first<string>("organizationId");
    const { members } = (await useTool(sana, "list_company_members", { org_id: other, orgId: other })).structuredContent;
    expect(members.map((m: { name: string }) => m.name)).toEqual(["sana"]);
  });
});
