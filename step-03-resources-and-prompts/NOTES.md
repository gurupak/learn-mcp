# Step 03 notes

**Live `/mcp` URL:** `https://learn-mcp-step-03.<your-subdomain>.workers.dev/mcp` (replace this after you deploy)

## What changed from step 2

- `src/resources.ts`: every note is a resource at `note://{id}` (one resource template). `resources/list` shows up to 50 notes; `resources/read` returns the note as Markdown. A missing note answers `-32602`, which the 2026-07-28 spec requires.
- `src/prompts.ts`: one prompt, `summarize_notes`, with an optional `tag`. Its message tells the model to use `list_notes` and `get_note`.
- `create_note` and `delete_note` now call `handler.notify.resourcesChanged()`, which sends `notifications/resources/list_changed` to clients listening on `subscriptions/listen`.

## Why the notification only reaches some clients

`notify` publishes to the listen streams held by **this handler, in this isolate**. Cloudflare may run several copies of the Worker, and a client whose listen stream is open on another copy is not told. That is fine here: the notification is only a hint to re-fetch the list, and the data itself is in KV, so nothing breaks if it is missed. (A Durable Object can fan events out across copies; that comes in step 15.)

## Watch the notification arrive

With `npm run dev` running, open two terminals. In the first, hold a listen stream open:

```bash
META='"_meta":{"io.modelcontextprotocol/protocolVersion":"2026-07-28","io.modelcontextprotocol/clientCapabilities":{},"io.modelcontextprotocol/clientInfo":{"name":"curl","version":"1"}}'
curl -N http://localhost:8787/mcp \
  -H 'content-type: application/json' -H 'accept: text/event-stream' \
  -H 'mcp-protocol-version: 2026-07-28' -H 'mcp-method: subscriptions/listen' \
  -d '{"jsonrpc":"2.0","id":1,"method":"subscriptions/listen","params":{'"$META"',"notifications":{"resourcesListChanged":true}}}'
```

In the second (set `META` again), create a note:

```bash
curl http://localhost:8787/mcp \
  -H 'content-type: application/json' -H 'accept: application/json, text/event-stream' \
  -H 'mcp-protocol-version: 2026-07-28' -H 'mcp-method: tools/call' -H 'mcp-name: create_note' \
  -d '{"jsonrpc":"2.0","id":2,"method":"tools/call","params":{'"$META"',"name":"create_note","arguments":{"title":"Call Ali","body":"March order"}}}'
```

The first terminal prints `notifications/subscriptions/acknowledged`, then `notifications/resources/list_changed`.

## Tool, resource or prompt?

| Feature | Kind | Why |
| --- | --- | --- |
| `list_notes`, `get_note` | Tool | The model decides when it needs to look something up. |
| `create_note`, `delete_note` | Tool | They change data, so they need annotations and (later) confirmation. |
| `note://{id}` | Resource | The user picks a note to attach as context; the app, not the model, chooses. |
| `summarize_notes` | Prompt | A task the user starts on purpose, from a menu. |

Nothing needs to move. `get_note` and the `note://` resource overlap on purpose, so clients that don't show resources still reach the text.

## Why prompts are rarely used, and what replaces them

A prompt is picked by the **user**, from a menu, and arrives as a fixed message at the start of a task. Many clients show prompts poorly or not at all. A **skill served over MCP** (step 10) is a folder of instructions the **model** loads by itself when a task needs it, a little at a time, so it costs no context until used and works the same in any client that supports skills. For reusable procedures, skills are the better fit.

## Testing in clients

- **Claude:** attach a note from your connector in the chat's attachment menu, and run *Summarize my notes* from the same place. Menus change, so check [Anthropic's connector guide](https://support.claude.com/en/articles/11175166-get-started-with-custom-connectors-using-remote-mcp) if you can't find them.
- **ChatGPT:** resource and prompt support varies; the notes tools still work.
- **If a client hides resources or prompts:** open the MCP Inspector (`npx @modelcontextprotocol/inspector`), connect to the `/mcp` URL and use its **Resources** and **Prompts** tabs.

## Practice

Practice: (write your answers here before opening the key)

## Reflection

- What I learned:
- What was hard and how I got past it:
- What I will learn next on my own:
