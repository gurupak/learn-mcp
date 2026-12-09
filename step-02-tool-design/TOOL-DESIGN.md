# Bad tool vs good tools

`src/bad-tool.ts` packs every notes action into one tool called `notes`. `src/tools.ts` has four focused tools. The model only sees each tool's **name, description, input schema and annotations** when it decides what to call, so those are prompts.

| | Bad (`notes`) | Good (`list_notes`, `get_note`, `create_note`, `delete_note`) | Why it matters |
| --- | --- | --- | --- |
| Name | One vague word | Verb plus noun, in the user's words | Clients such as claude.ai search tool names for the user's words; "save a note" matches `create_note`, not `notes`. |
| Description | None | What it does, when to use it, what to call first | The model picks tools by reading this. |
| Input schema | `action: string`, `data: any` | Required fields, length limits, ID pattern, tag rules, defaults | Bad calls fail early with a message that says how to fix them. |
| Output | Text `"ok"` | Short text plus `structuredContent` checked by an `outputSchema` | The model gets facts (IDs, titles) it can use in the next call. |
| Annotations | None | `readOnlyHint` on reads, `destructiveHint` on delete | Hosts can skip confirmations for reads and ask before a delete. |
| Errors | `throw new Error("bad action")` | `isError: true` with "No note has the ID …, call list_notes" | The model can recover on its own instead of giving up. |
| Delete of a missing note | Reports success | Says nothing was deleted | The model never tells the user something false. |

With the bad tool the model has to guess the `action` string (is it `delete`, `del` or `remove`?). With the good tools there is nothing to guess, which is why they get called correctly far more often.
