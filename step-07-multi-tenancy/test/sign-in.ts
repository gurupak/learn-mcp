import { env, exports } from "cloudflare:workers";
import authTables from "../migrations/0001_auth.sql?raw";
import tenantTable from "../migrations/0002_tenants.sql?raw";
import tenantDatabase from "../migrations/0003_tenant_database.sql?raw";

const url = env.BETTER_AUTH_URL;
const redirect_uri = "http://127.0.0.1:9999/callback";

// The test database starts empty, so create the same tables as our three migrations.
export async function createTables() {
  const statements = [authTables, tenantTable, tenantDatabase].join("\n").split(";").map((sql) => sql.trim()).filter(Boolean);
  await env.AUTH_DB.batch(statements.map((sql) => env.AUTH_DB.prepare(sql)));
}

async function send(path: string, body?: object, cookie = "") {
  const response = await exports.default!.fetch(url + path, {
    method: body ? "POST" : "GET",
    headers: { "content-type": "application/json", origin: url, cookie },
    body: body && JSON.stringify(body),
    redirect: "manual",
  });
  if (response.status >= 400) throw new Error(`${path} answered ${response.status}: ${await response.text()}`);
  return response;
}

// Does what Claude and a person do together: register the app, create an account
// (or sign in to an existing one), allow the app, and swap the one-time code for a token.
export async function connect(name: string, { existing = false } = {}) {
  const app = (await (
    await send("/api/auth/oauth2/register", { client_name: "Test app", redirect_uris: [redirect_uri], token_endpoint_auth_method: "none", application_type: "native" })
  ).json()) as { client_id: string };

  const account = { email: `${name}@example.com`, password: "a-long-test-password" };
  const signIn = existing
    ? await send("/api/auth/sign-in/email", account)
    : await send("/api/auth/sign-up/email", { ...account, name });
  const { user } = (await signIn.json()) as { user: { id: string } };
  const cookie = signIn.headers.getSetCookie().map((c) => c.split(";")[0]).join("; ");

  // PKCE: the app proves at the end that it is the same app that started.
  const verifier = crypto.randomUUID() + crypto.randomUUID();
  const hash = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(verifier));
  const code_challenge = Buffer.from(hash).toString("base64url");

  const query = new URLSearchParams({
    client_id: app.client_id, redirect_uri, code_challenge, code_challenge_method: "S256",
    response_type: "code", scope: "openid offline_access", state: "test", resource: `${url}/mcp`,
  });
  const authorize = await send(`/api/auth/oauth2/authorize?${query}`, undefined, cookie);
  const consentPage = new URL(authorize.headers.get("location")!, url);
  const consent = await send("/api/auth/oauth2/consent", { accept: true, oauth_query: consentPage.search.slice(1) }, cookie);
  const back = new URL(((await consent.json()) as { url: string }).url);

  const response = await exports.default!.fetch(`${url}/api/auth/oauth2/token`, {
    method: "POST",
    body: new URLSearchParams({
      grant_type: "authorization_code", code: back.searchParams.get("code")!, redirect_uri,
      client_id: app.client_id, code_verifier: verifier, resource: `${url}/mcp`,
    }),
  });
  const { access_token } = (await response.json()) as { access_token: string };
  return { userId: user.id, token: access_token };
}
