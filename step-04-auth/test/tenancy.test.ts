import { env, exports } from "cloudflare:workers";
import { beforeAll, describe, expect, it } from "vitest";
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

// Sends one MCP request as this person.
async function ask(person: Person, method: string, params: Record<string, unknown> = {}) {
  const name = params.name ?? params.uri;
  const response = await exports.default!.fetch("http://localhost/mcp", {
    method: "POST",
    headers: {
      "content-type": "application/json",
      accept: "application/json, text/event-stream",
      authorization: `Bearer ${person.token}`,
      "mcp-protocol-version": "2026-07-28",
      "mcp-method": method,
      ...(name ? { "mcp-name": String(name) } : {}),
      host: "localhost",
    },
    body: JSON.stringify({
      jsonrpc: "2.0",
      id: 1,
      method,
      params: {
        ...params,
        _meta: {
          "io.modelcontextprotocol/protocolVersion": "2026-07-28",
          "io.modelcontextprotocol/clientCapabilities": {},
        },
      },
    }),
  });
  // any: each method has its own result shape, and we only check a few fields.
  return (await response.json()) as { result?: any; error?: { code: number } };
}

const useTool = async (person: Person, name: string, args: Record<string, unknown> = {}) =>
  (await ask(person, "tools/call", { name, arguments: args })).result;

const addNote = async (person: Person, title: string): Promise<string> =>
  (await useTool(person, "create_note", { title, body: `Written for the test: ${title}` })).structuredContent.note.id;

const titlesOf = async (person: Person): Promise<string[]> =>
  (await useTool(person, "list_notes")).structuredContent.notes.map((n: { title: string }) => n.title);

describe("step 04 notes stay with their owner", () => {
  it("hides a note from another company, even from someone who knows its ID", async () => {
    const id = await addNote(aisha, "Aisha's price list");

    expect(await titlesOf(bilal)).not.toContain("Aisha's price list");
    expect((await useTool(bilal, "get_note", { id })).isError).toBe(true);
    expect((await useTool(bilal, "delete_note", { id })).isError).toBe(true);
    expect((await ask(bilal, "resources/read", { uri: `note://${id}` })).error?.code).toBe(-32602);
    const attachable = (await ask(bilal, "resources/list")).result.resources.map((r: { uri: string }) => r.uri);
    expect(attachable).not.toContain(`note://${id}`);

    // Aisha still has it, so Bilal's delete really did nothing.
    expect(await titlesOf(aisha)).toContain("Aisha's price list");
  });

  it("hides a note from a colleague in the same company", async () => {
    const id = await addNote(sana, "Sana's draft");
    expect(await titlesOf(bilal)).not.toContain("Sana's draft");
    expect((await useTool(bilal, "get_note", { id })).isError).toBe(true);
  });

  it("never lets the model choose a company or a user", async () => {
    const { result } = await ask(aisha, "tools/list");
    for (const tool of result.tools) {
      const inputs = Object.keys(tool.inputSchema.properties ?? {}).join(" ");
      expect(inputs, tool.name).not.toMatch(/org|company|user|role/i);
    }
  });
});

describe("step 04 list_company_members", () => {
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
