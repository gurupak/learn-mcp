// One prompt: a message template the USER picks (for example from a slash
// menu) to start a task. Prompts are rarely used today; step 10 replaces this
// kind of reusable procedure with a skill served over MCP.
import type { McpServer } from "@modelcontextprotocol/server";
import { z } from "zod";

export function registerNotesPrompts(server: McpServer): void {
  server.registerPrompt(
    "summarize_notes",
    {
      title: "Summarize my notes",
      description: "Summarize your saved notes, optionally only the ones with one tag.",
      argsSchema: z.object({
        tag: z.string().max(30).optional().describe("Only summarize notes with this tag, e.g. customers"),
      }),
    },
    ({ tag }) => ({
      messages: [
        {
          role: "user",
          content: {
            type: "text",
            text:
              `Summarize my saved notes${tag ? ` tagged "${tag}"` : ""}. ` +
              `First call list_notes${tag ? ` with tag "${tag}"` : ""} (follow nextCursor until there are no more pages), ` +
              "then read each note with get_note, or from its note:// resource if it is attached. " +
              "Group the summary by theme, list any follow-ups with who and when, and name the note ID behind each point. " +
              "If there are no notes, say so instead of guessing.",
          },
        },
      ],
    }),
  );
}
