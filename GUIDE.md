# My guide to the bootcamp

Short notes for working through **Build and Sell MCP Apps** one step at a time. The step READMEs are the real instructions; this page is how to approach them.

## The idea in one minute

- **Host** (Claude, ChatGPT) runs an **MCP client** that calls your **MCP server** at a URL ending in `/mcp`.
- Your server offers three things: **tools** (the model calls them), **resources** (the user attaches them), **prompts** (the user picks them).
- The server is **stateless**: every request builds a fresh server, and anything that must last goes in a store (KV, D1, Neon, Durable Objects), never in memory.
- Every step adds to the **same** server for the client **Stockroom**, deployed as its own Worker (`learn-mcp-step-NN`) so earlier steps stay live for grading.

## How to do each step

1. **Read** the step's *Learn first* links, *Stockroom's ask* and the *Submission checklist* first, so you know what "done" means.
2. **Open a new thread** in your Claude project for the step. Paste the step's prompts in order. Ask for a **plan before code** and read it.
3. **Copy the previous step** (steps 2 to 20) with the step's first prompt. It follows *Copying a step* in `AGENTS.md`: new Worker name, new resources, today's UTC date.
4. **Test locally** before deploying: `npm test`, then `npm run dev` and the MCP Inspector (`npx @modelcontextprotocol/inspector` → `http://localhost:8787/mcp`).
5. **Deploy** with `npm run deploy`, then add the URL + `/mcp` as a custom connector in Claude and as a custom MCP server in ChatGPT. Take `claude.png` and `chatgpt.png`.
6. **Write `NOTES.md`**: live URL at the top, practice answers, and the three reflection lines in your own words.
7. **Commit, tag `step-NN-done` and push** in GitHub Desktop. Claude never commits for you.

Rule of thumb: if you can't explain a file in one sentence, ask Claude to explain it before moving on. The milestone defences (steps 4, 8, 10, 15, 18, 21) ask you to.

## Where steps 1 to 3 stand

Steps 1 to 3 are built and tested locally on this branch. Each folder has a `NOTES.md` with how to run, test and deploy it.

| Step | What is built | Tests | Left for you |
| --- | --- | --- | --- |
| 01 Hello world | `greet` and `get_time` on `createMcpHandler` + MCP SDK v2 | 5 pass | Deploy, connect in Claude and ChatGPT, screenshots, practice, reflection, tag |
| 02 Tool design | Four notes tools on Workers KV, output schemas, annotations, readable errors, bad vs good comparison (`TOOL-DESIGN.md`) | 6 pass | Same, plus create the KV namespace (or let the first deploy create it) |
| 03 Resources and prompts | `note://{id}` resources, `summarize_notes` prompt, list-changed notifications | 12 pass | Same, plus try the curl listen demo in `NOTES.md` |

Steps 4 onward need your own accounts (Cloudflare D1 for Better Auth, then Neon, Stripe test mode), so they are best done together, one thread per step.

## Things that tripped me up (2026-07-28 spec, SDK v2)

- **No handshake.** Raw requests need `MCP-Protocol-Version: 2026-07-28`, an `Mcp-Method` header (plus `Mcp-Name` for `tools/call`, `prompts/get` and `resources/read`), and a `_meta` object with `protocolVersion`, `clientCapabilities` and `clientInfo`. See `test/mcp.ts` in any step. Real clients do this for you.
- **A missing resource answers `-32602`**, not the old `-32002`.
- **Tests call the Worker directly**, so set a `Host` header or the handler refuses the request.
- **`compatibility_date` is in UTC.** If your local date is already ahead of UTC (late evening east of London), that date gets rejected.
- **The handler is created once at module level**; `handler.notify` only reaches listen streams on that handler, in that isolate.
- **Inside the factory, read bindings with `import { env } from "cloudflare:workers"`**: the factory isn't given `env`.

## About my usual stack

I normally use Next.js (App Router, shadcn/ui) and FastAPI + SQLModel. This bootcamp deliberately uses **TypeScript on Cloudflare Workers** for every step and forbids Python in the steps (see `docs/why-typescript-and-workers.md`), so I follow its stack here. The widgets from step 9 are React, so my React and shadcn experience still carries over.
