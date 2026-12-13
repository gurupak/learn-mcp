Live MCP URL: https://learn-mcp-step-01.gurumcpapp.workers.dev/mcp

# Step 01 notes
Build a starting MCP app, which has two tools greet and get_time. 
Its deployed on Cloudflare, using the npx package wrangler.

## What I built

<!-- In your own words (2 to 4 sentences): what the server does, and why the
handler is created once but the McpServer is built per request. -->
Build a starting MCP app, which has two tools greet and get_time. 
Its deployed on Cloudflare, using the npx package wrangler.
Each request is treated separatetly, nothing gets mixed up when multiple requests are coming to server. 

## How to run, test and deploy

Run everything from inside `step-01-hello-world/`.

```bash
npm install          # install the pinned dependencies
npm run typecheck    # wrangler types && tsc (type-check only, no build output)
npm test             # Vitest in the Workers runtime, incl. 20 concurrent greet calls
npm run dev          # local server at http://localhost:8787/mcp
npm run deploy       # publish to Cloudflare as learn-mcp-step-01
```

Inspect a server (local or live) with the MCP Inspector:

```bash
npx @modelcontextprotocol/inspector@2.19.0                # web UI: Streamable HTTP + the /mcp URL
npx @modelcontextprotocol/inspector@2.19.0 --cli <url>/mcp --transport http --method tools/list
npx @modelcontextprotocol/inspector@2.19.0 --cli <url>/mcp --transport http --method tools/call --tool-name greet --tool-arg name=Irfan
```

Tools:

- `greet(name)`: returns "Hello, <name>! Welcome to Stockroom."
- `get_time(timezone?)`: current time in an IANA time zone (default UTC); an unknown zone returns a recoverable `isError` result.

Secrets: none in this step. `.dev.vars.example` is the template for later steps
(`.dev.vars` is for local secrets and is git-ignored; `wrangler secret put` is for the deployed Worker).

Clients: added as a custom connector in Claude (No sign-in) and as a custom MCP
server in ChatGPT Plugins (No authentication). Screenshots: `claude.png`, `chatgpt.png`.

## Practice

<!-- Practice: 1 ?, 2 ?, ... (answer before opening the answers) -->
Practice: 
1 - B
2 - D
3 - C
4 - C
5 - A
6 - C
7 - D
8 - C
9 - B
10 - C
## Reflection

Three lines, in your own words:
- What I learned: MCP app, with tools 
- What was hard and how I got past it: TLS didn't setup instantly on cloudflare, took 5 mins. Method not found once came when get_time was called and correct parameter was not passed. 
- What I will learn next on my own: wrangler
