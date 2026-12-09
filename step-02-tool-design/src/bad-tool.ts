// ⚠️ A deliberately BAD tool, kept for comparison only. It is NOT registered
// on the server. See TOOL-DESIGN.md for why each choice hurts.
import type { McpServer } from "@modelcontextprotocol/server";
import { z } from "zod";

export function registerBadNotesTool(server: McpServer, kv: KVNamespace): void {
  server.registerTool(
    "notes", // vague: does it list, read, save or delete?
    {
      // no description at all: the model must guess from the name
      inputSchema: z.object({
        action: z.string(), // free text instead of an enum
        data: z.any(), // anything goes, so nothing is checked
      }),
      // no annotations: hosts can't tell that it may delete things
    },
    async ({ action, data }) => {
      if (action === "del") {
        await kv.delete(String(data));
        return { content: [{ type: "text", text: "ok" }] }; // "ok" even if nothing existed
      }
      throw new Error("bad action"); // opaque, and the model can't recover
    },
  );
}
