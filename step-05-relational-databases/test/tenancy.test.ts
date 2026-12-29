import { env } from "cloudflare:workers";
import { beforeAll, describe, expect, it } from "vitest";
import { ask, useTool } from "./ask";
import { connect, createTables } from "./sign-in";

type Person = Awaited<ReturnType<typeof connect>>;
let aisha: Person; // works alone in her own company
let bilal: Person; // the admin of another company
let sana: Person; // a normal member of Bilal's company

beforeAll(async () => {
  await createTables();
  aisha = await connect("aisha");
  bilal = await connect("bilal");
  sana = await connect("sana");

  // Move Sana into Bilal's company, then sign her in again for that company.
  const { organizationId } = (await env.AUTH_DB.prepare("SELECT organizationId FROM member WHERE userId = ?")
    .bind(bilal.userId).first<{ organizationId: string }>())!;
  await env.AUTH_DB.prepare("UPDATE member SET organizationId = ?, role = 'member' WHERE userId = ?")
    .bind(organizationId, sana.userId).run();
  sana = await connect("sana", { existing: true });
});

describe("step 05 tools", () => {
  it("never lets the model choose a company or a user", async () => {
    const { result } = await ask(aisha, "tools/list");
    for (const tool of result.tools) {
      const inputs = Object.keys(tool.inputSchema.properties ?? {}).join(" ");
      expect(inputs, tool.name).not.toMatch(/org|company|user|role/i);
    }
  });
});

describe("step 05 list_company_members", () => {
  it("shows an admin the people in their own company only", async () => {
    const { members } = (await useTool(bilal, "list_company_members")).structuredContent;
    expect(members).toEqual([
      { name: "bilal", email: "bilal@example.com", role: "admin" },
      { name: "sana", email: "sana@example.com", role: "member" },
    ]);
  });

  it("refuses a member with a clear message", async () => {
    const result = await useTool(sana, "list_company_members");
    expect(result.isError).toBe(true);
    expect(result.content[0].text).toContain("403 Forbidden");
  });

  it("refuses an admin on the next call after they lose the role", async () => {
    const setRole = (role: string) =>
      env.AUTH_DB.prepare("UPDATE member SET role = ? WHERE userId = ?").bind(role, bilal.userId).run();

    await setRole("member");
    expect((await useTool(bilal, "list_company_members")).isError).toBe(true); // same token as before
    await setRole("admin");
    expect((await useTool(bilal, "list_company_members")).isError).toBeUndefined();
  });
});
