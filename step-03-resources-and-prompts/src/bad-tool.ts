// ⚠️ A deliberately BAD tool, for comparison only (Task 6).
// It is NOT registered in index.ts, so it never reaches Claude or ChatGPT.
// Compare it line by line with create_note in index.ts; see TOOL-DESIGN.md.
import type { McpServer } from "@modelcontextprotocol/server";
import { env } from "cloudflare:workers";
import { z } from "zod";

export function registerBadNoteTool(server: McpServer) {
  server.registerTool(
    // Bad name: says nothing, and matches none of the user's words ("note", "save").
    "do",
    {
      // No title, no description: the model has to guess what this is for.
      // Loose schema: any strings, no limits, no enum, no .describe().
      // One tool, many jobs: "action" could be add, list, delete...
      inputSchema: z.object({ action: z.string(), data: z.string().optional() }),
      // No annotations: the host can't tell this tool reads from one that deletes.
      // No outputSchema: code can't rely on the result's shape.
    },
    async ({ action, data }) => {
      if (action === "add") {
        // No try/catch: if KV fails, the model gets an opaque crash.
        // Date.now() as the ID: two calls in the same millisecond overwrite each other.
        const id = String(Date.now());
        await env.NOTES.put("n" + id, data ?? "");
        // Raw JSON in the text: no summary for people, no structuredContent for code.
        return { content: [{ type: "text", text: JSON.stringify({ ok: 1, id }) }] };
      }
      // Unhelpful error: no hint about which actions exist or what to do next.
      return { content: [{ type: "text", text: "ERR" }] };
    },
  );
}
