# Step 02: a bad tool vs a good one

`src/bad-tool.ts` holds a deliberately bad tool, `do`. `create_note` in `src/index.ts` does the same job well. The bad tool is never registered, so it never reaches a client.

| | Bad: `do` | Good: `create_note` | Why the good one gets called correctly more often |
|---|---|---|---|
| Name | `do` | `create_note` | Clients search tool names for the user's words ("save a note"). `do` matches nothing, so it may never be shown to the model. |
| Description | none | Says what it does, what it returns, and to use `list_notes` or `get_note` for reading | The model picks tools from their descriptions. With none, it guesses, or picks another tool. |
| Input schema | `action: string`, `data?: string` | `title` 1–120 chars, `body` 1–2000, `kind` from an enum, each with `.describe()` | A tight schema shows the model exactly what to send, and rejects a bad call before any code runs. |
| Granularity | one tool, many `action`s | one tool per job | A read and a delete can't share one set of annotations, so a multi-action tool can't be marked safe *or* dangerous. |
| Annotations | none | `readOnlyHint: false`, `destructiveHint: false`, `idempotentHint: false` | Hosts use these to decide when to ask the user first. |
| Output | `{"ok":1,"id":"…"}` as text | A short sentence + `structuredContent` checked by an `outputSchema` | People read the sentence; code (tests, widgets) reads the JSON reliably. |
| Errors | `"ERR"`, or a crash if KV fails | `isError` + what went wrong + what to do next | The model can recover ("call list_notes") instead of telling the user the server is broken. |
| IDs | `Date.now()` | `crypto.randomUUID()` | Two calls in the same millisecond would overwrite each other's note. |
| Input size | `data` has no limit, so a 5 MB note is accepted | `body` is `.min(1).max(2000)` in the schema | A huge note is sent back into the model's context later and floods it; the schema refuses it before any code runs |

<!-- Add one row of your own below: something else you'd change about `do`, and why. -->
