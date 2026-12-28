import { env, exports } from "cloudflare:workers";
import { beforeAll, describe, expect, it } from "vitest";
import { createAuth } from "../src/auth";
import { connect, createTables } from "./sign-in";

const baseURL = "http://localhost:5173";
const newAuth = () => createAuth({ database: env.AUTH_DB, baseURL, secret: env.BETTER_AUTH_SECRET });

beforeAll(createTables);

async function signUp(name: string) {
  const { headers, response } = await newAuth().api.signUpEmail({
    body: { name, email: `${name}@example.com`, password: "a-long-test-password" },
    returnHeaders: true,
  });
  return { userId: response.user.id, cookie: headers.get("set-cookie")?.split(";")[0] ?? "" };
}

describe("step 04 sign-in", () => {
  it("gives a new user a personal company, with the admin role", async () => {
    const { userId, cookie } = await signUp("aisha");
    const members = await env.AUTH_DB.prepare('select organizationId, role from member where userId = ?').bind(userId).all();
    expect(members.results).toEqual([{ organizationId: expect.any(String), role: "admin" }]);

    // The session already points at that company.
    const session = await newAuth().api.getSession({ headers: new Headers({ cookie }) });
    expect(session?.session.activeOrganizationId).toBe(members.results[0]?.organizationId);
  });

  it("gives two users two different companies", async () => {
    await signUp("bilal");
    await signUp("sana");
    const rows = await env.AUTH_DB.prepare(
      "select distinct m.organizationId from member m join user u on u.id = m.userId where u.name in ('bilal', 'sana')",
    ).all();
    expect(rows.results).toHaveLength(2);
  });

  it("refuses a wrong password", async () => {
    await signUp("omar");
    const attempt = newAuth().api.signInEmail({ body: { email: "omar@example.com", password: "not-the-password" } });
    await expect(attempt).rejects.toThrow("Invalid email or password");
  });

  it("tells an app where to sign in", async () => {
    const url = `${env.BETTER_AUTH_URL}/.well-known/oauth-protected-resource/mcp`;
    const response = await exports.default!.fetch(new Request(url));
    expect(await response.json()).toMatchObject({
      resource: `${env.BETTER_AUTH_URL}/mcp`,
      authorization_servers: [`${env.BETTER_AUTH_URL}/api/auth`],
    });
  });

  it("serves the three pages, and blocks other sites from framing them", async () => {
    for (const path of ["/sign-in", "/select-company", "/consent"]) {
      const response = await exports.default!.fetch(new Request(env.BETTER_AUTH_URL + path));
      expect(response.status).toBe(200);
      expect(response.headers.get("content-security-policy")).toContain("frame-ancestors 'none'");
    }
  });
});

// Asks /mcp for its list of tools, with or without a token.
function listTools(token?: string) {
  return exports.default!.fetch("http://localhost/mcp", {
    method: "POST",
    headers: {
      "content-type": "application/json",
      accept: "application/json, text/event-stream",
      "mcp-protocol-version": "2026-07-28",
      "mcp-method": "tools/list",
      host: "localhost",
      ...(token ? { authorization: `Bearer ${token}` } : {}),
    },
    body: JSON.stringify({
      jsonrpc: "2.0",
      id: 1,
      method: "tools/list",
      params: {
        _meta: {
          "io.modelcontextprotocol/protocolVersion": "2026-07-28",
          "io.modelcontextprotocol/clientCapabilities": {},
        },
      },
    }),
  });
}

describe("step 04 lock on /mcp", () => {
  it("answers 401 without a token, and says where to sign in", async () => {
    const response = await listTools();
    expect(response.status).toBe(401);
    expect(response.headers.get("www-authenticate")).toContain(
      `resource_metadata="${env.BETTER_AUTH_URL}/.well-known/oauth-protected-resource/mcp"`,
    );
  });

  it("refuses a made-up token and a token that was changed", async () => {
    const { token } = await connect("hira");
    const [header, claims, signature] = token.split(".");
    const changed = JSON.parse(atob(claims!.replaceAll("-", "+").replaceAll("_", "/")));
    changed.org_id = "another-company";
    const forged = [header, Buffer.from(JSON.stringify(changed)).toString("base64url"), signature].join(".");

    expect((await listTools("made-up")).status).toBe(401);
    expect((await listTools(forged)).status).toBe(401);
  });

  it("lets a signed-in person in, and stops them as soon as they are removed", async () => {
    const { userId, token } = await connect("bilal-two");
    expect((await listTools(token)).status).toBe(200);

    await env.AUTH_DB.prepare("DELETE FROM member WHERE userId = ?").bind(userId).run();
    expect((await listTools(token)).status).toBe(403); // the same token, still not expired
  });
});
