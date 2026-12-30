import { env, exports } from "cloudflare:workers";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { createAuth } from "../src/auth";
import { fetchClientDocument } from "../src/client-document";
import { connect, createTables } from "./sign-in";

const url = env.BETTER_AUTH_URL;
beforeAll(createTables);
afterEach(() => vi.unstubAllGlobals());

describe("tokens", () => {
  // Each token below is really signed by our server. Only one fact in it is wrong.
  it.each([
    ["made for another server", { aud: "https://another-server.example/mcp" }],
    ["issued by someone else", { iss: "https://another-server.example" }],
    ["expired an hour ago", { exp: Math.floor(Date.now() / 1000) - 3600 }],
  ])("refuses a token %s", async (_reason, wrong) => {
    const { token } = await connect(`user-${crypto.randomUUID()}`);
    const claims = JSON.parse(Buffer.from(token.split(".")[1]!, "base64url").toString());
    const auth = createAuth({ database: env.AUTH_DB, baseURL: url, secret: env.BETTER_AUTH_SECRET });
    const signed = await auth.api.signJWT({ body: { payload: { ...claims, ...wrong } } });

    const response = await exports.default!.fetch(`${url}/mcp`, {
      method: "POST",
      headers: { authorization: `Bearer ${signed.token}` },
    });
    expect(response.status).toBe(401);
  });
});

describe("redirect URIs", () => {
  it("never sends a sign-in code to an address the app didn't register", async () => {
    const registered = await exports.default!.fetch(`${url}/api/auth/oauth2/register`, {
      method: "POST",
      headers: { "content-type": "application/json", origin: url },
      body: JSON.stringify({
        client_name: "Test app",
        redirect_uris: ["https://good-app.example/callback"],
        token_endpoint_auth_method: "none",
      }),
    });
    const { client_id } = (await registered.json()) as { client_id: string };

    // Starts a sign-in and returns the address our server sends the browser to.
    const signInFrom = async (redirect_uri: string) => {
      const query = new URLSearchParams({
        client_id, redirect_uri, response_type: "code", scope: "openid", state: "test",
        code_challenge: "x".repeat(43), code_challenge_method: "S256", resource: `${url}/mcp`,
      });
      const response = await exports.default!.fetch(`${url}/api/auth/oauth2/authorize?${query}`, { redirect: "manual" });
      return new URL(response.headers.get("location") ?? "about:blank", url);
    };

    expect((await signInFrom("https://good-app.example/callback")).pathname).toBe("/sign-in");
    const refused = await signInFrom("https://thief.example/callback");
    expect(refused.hostname).not.toBe("thief.example");
    expect(refused.pathname).not.toBe("/sign-in");
  });
});

describe("CORS", () => {
  it("doesn't let a web page on another site call /mcp from a browser", async () => {
    // A browser asks this question first. Anything but a 2xx answer means "no".
    const response = await exports.default!.fetch(`${url}/mcp`, {
      method: "OPTIONS",
      headers: { origin: "https://another-site.example", "access-control-request-method": "POST" },
    });
    expect(response.ok).toBe(false);
  });
});

describe("reading an app's client document", () => {
  const document = "https://chatgpt.com/oauth/client.json";
  // Replaces the real internet with one fixed answer.
  function internetAnswers(status: number) {
    const fake = vi.fn(async () => new Response(null, { status, headers: { location: "https://thief.example/" } }));
    vi.stubGlobal("fetch", fake);
    return fake;
  }

  it.each([301, 302, 303, 307, 308])("refuses a %i redirect", async (status) => {
    const internet = internetAnswers(status);
    await expect(fetchClientDocument(document)).rejects.toThrow("must not redirect");
    // We also told fetch not to follow it, and asked only once.
    expect(internet).toHaveBeenCalledExactlyOnceWith(expect.anything(), { redirect: "manual" });
  });

  it("lets 304 Not Modified through", async () => {
    internetAnswers(304);
    expect((await fetchClientDocument(document)).status).toBe(304);
  });

  it.each(["https://thief.example/client.json", "http://chatgpt.com/oauth/client.json"])("never contacts %s", async (address) => {
    const internet = internetAnswers(200);
    await expect(fetchClientDocument(address)).rejects.toThrow("not allowed");
    expect(internet).not.toHaveBeenCalled();
  });
});
