# Step 02 notes

**Live `/mcp` URL:** `https://learn-mcp-step-02.<your-subdomain>.workers.dev/mcp` (replace this after you deploy)

## What changed from step 1

- `greet` and `get_time` are replaced by four notes tools in `src/tools.ts`: `list_notes`, `get_note`, `create_note`, `delete_note`.
- `src/notes.ts` is the only code that touches KV. Each note is one key, `note:<id>`; its title, tags and date are also stored as KV metadata so `list_notes` needs one KV call per page.
- Every tool has a tight Zod input schema, an `outputSchema`, returns `structuredContent` plus a short text summary, and has annotations (`readOnlyHint` on reads, `destructiveHint` on delete).
- Missing notes and bad input come back as readable errors (`isError: true`) that tell the model what to do next.
- `src/bad-tool.ts` (not registered) and `TOOL-DESIGN.md` compare a bad design with the good one.

## Why not keep notes in memory?

Cloudflare runs many copies of the Worker and drops idle ones. A note saved in a module variable would be missing when another copy answers the next call, and gone after a restart. KV is shared by every copy. It is eventually consistent (up to about a minute to reach other regions), which is fine for notes.

## Run, test, deploy

```bash
npm install
npm test                                         # 6 tests, run against a local KV
npm run dev
npx wrangler kv namespace create learn-mcp-step-02-notes   # add the printed id to wrangler.jsonc
npm run deploy
```

## Prompts to test tool choice in Claude and ChatGPT

1. "Remember that Ali wants 40 boxes of tea by Friday." → `create_note`
2. "What have I written down so far?" → `list_notes`
3. "Show me the note about Ali's order." → `list_notes`, then `get_note`
4. "Which of my notes are about customers?" → `list_notes` with a tag
5. "Throw away the note about Ali, it's done." → `list_notes`, then `delete_note` (the host should ask first)

## Practice

Practice: (write your answers here before opening the key)

## Reflection

- What I learned:
- What was hard and how I got past it:
- What I will learn next on my own:
