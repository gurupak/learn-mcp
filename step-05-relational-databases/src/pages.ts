// The three small pages a person sees while connecting Claude or ChatGPT.
// Plain HTML: each page only collects a click or a form and sends it to Better Auth.

const PAGES: Record<string, { title: string; body: string; script: string }> = {
  "/sign-in": {
    title: "Sign in to Stockroom",
    body: `
      <form id="form">
        <label id="name-row" hidden>Your name <input name="name" autocomplete="name"></label>
        <label>Email <input name="email" type="email" autocomplete="email" required></label>
        <label>Password <input name="password" type="password" minlength="8" required></label>
        <button id="submit">Sign in</button>
      </form>
      <button id="switch" class="link">New here? Create an account</button>`,
    script: `
      let creating = false;
      $("switch").onclick = () => {
        creating = !creating;
        $("name-row").hidden = !creating;
        $("submit").textContent = creating ? "Create account" : "Sign in";
        $("switch").textContent = creating ? "Have an account? Sign in" : "New here? Create an account";
      };
      $("form").onsubmit = (event) => {
        event.preventDefault();
        const { name, email, password } = Object.fromEntries(new FormData($("form")));
        run(async () => next(creating
          ? await post("/sign-up/email", { name: name || email, email, password })
          : await post("/sign-in/email", { email, password })));
      };`,
  },

  "/select-company": {
    title: "Choose a company",
    body: `<p>Which company is this connection for?</p><div id="companies"></div>`,
    script: `
      run(async () => {
        for (const company of await get("/organization/list")) {
          const button = document.createElement("button");
          button.textContent = company.name; // textContent: never treat a name as HTML
          button.onclick = () => run(async () => {
            await post("/organization/set-active", { organizationId: company.id });
            next(await post("/oauth2/continue", { postLogin: true }));
          });
          $("companies").append(button);
        }
      });`,
  },

  "/consent": {
    title: "Allow this app?",
    body: `
      <p><strong id="app">An app</strong> wants to use your Stockroom notes.</p>
      <p>Signed in as <strong id="user"></strong><br>Company: <strong id="company"></strong><br>
      You will return to: <strong id="return"></strong></p>
      <button id="allow">Allow</button> <button id="deny" class="link">Cancel</button>`,
    script: `
      const query = new URLSearchParams(location.search);
      $("return").textContent = new URL(query.get("redirect_uri")).host;
      $("allow").onclick = () => run(async () => next(await post("/oauth2/consent", { accept: true })));
      $("deny").onclick = () => run(async () => next(await post("/oauth2/consent", { accept: false })));
      run(async () => {
        const [app, me, companies] = await Promise.all([
          get("/oauth2/public-client?client_id=" + encodeURIComponent(query.get("client_id"))),
          get("/get-session"),
          get("/organization/list"),
        ]);
        $("app").textContent = app.client_name || "An app";
        $("user").textContent = me.user.email;
        $("company").textContent = companies.find((c) => c.id === me.session.activeOrganizationId)?.name;
      });`,
  },
};

// Helpers shared by the three pages.
const SHARED_SCRIPT = `
  const $ = (id) => document.getElementById(id);
  async function call(path, options) {
    const response = await fetch("/api/auth" + path, options);
    const data = await response.json().catch(() => null);
    if (!response.ok) throw new Error(data?.message || data?.error_description || "Something went wrong. Try again.");
    return data;
  }
  const get = (path) => call(path);
  // oauth_query is the signed request from Claude or ChatGPT that brought the person here.
  // Sending it back lets Better Auth continue where it stopped.
  const post = (path, body) => call(path, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(location.search ? { ...body, oauth_query: location.search.slice(1) } : body),
  });
  // Better Auth answers with the next address: another page, or back to the app.
  function next(data) {
    if (data?.url) location.href = data.url;
    else $("message").textContent = "You are signed in. You can close this page.";
  }
  async function run(action) {
    $("message").textContent = "";
    try { await action(); } catch (error) { $("message").textContent = error.message; }
  }`;

const STYLE = `
  :root { color-scheme: light dark; } /* follow the computer's light or dark mode */
  body { font: 16px system-ui; max-width: 22rem; margin: 4rem auto; padding: 0 1rem; }
  label { display: block; margin: 0 0 1rem; } [hidden] { display: none; }
  input { display: block; width: 100%; box-sizing: border-box; padding: .5rem; font: inherit; }
  button { padding: .5rem 1rem; font: inherit; cursor: pointer; margin: 0 .5rem .5rem 0; }
  .link { color: inherit; background: none; border: 0; padding: .5rem 0; text-decoration: underline; }`;

// Returns the page for this path, or null if it isn't one of ours.
export function renderPage(pathname: string): Response | null {
  const page = Object.hasOwn(PAGES, pathname) ? PAGES[pathname] : undefined;
  if (!page) return null;

  // Content-Security-Policy: the browser runs only the script carrying this one-time
  // code, and no other site may show our pages inside a frame.
  const nonce = crypto.randomUUID();
  const html = `<!doctype html><html lang="en"><head><meta charset="utf-8">
    <meta name="viewport" content="width=device-width"><title>${page.title}</title>
    <style nonce="${nonce}">${STYLE}</style></head>
    <body><h1>${page.title}</h1>${page.body}<p id="message" role="alert"></p>
    <script nonce="${nonce}">${SHARED_SCRIPT}${page.script}</script></body></html>`;
  return new Response(html, {
    headers: {
      "content-type": "text/html; charset=utf-8",
      "cache-control": "no-store",
      "referrer-policy": "no-referrer",
      "content-security-policy":
        `default-src 'none'; script-src 'nonce-${nonce}'; style-src 'nonce-${nonce}'; ` +
        "connect-src 'self'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'",
    },
  });
}
