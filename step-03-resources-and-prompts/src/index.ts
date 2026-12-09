import { McpServer } from "@modelcontextprotocol/server";
import { createMcpHandler } from "agents/mcp/server";
import { env } from "cloudflare:workers";
import { registerNotesPrompts } from "./prompts";
import { registerNotesResources } from "./resources";
import { registerNotesTools } from "./tools";

// Builds a brand-new MCP server for ONE request. The same notes are reachable
// three ways: tools (the model picks), resources (the user or app picks) and
// a prompt (the user picks).
function createServer(): McpServer {
  const server = new McpServer({ name: "learn-mcp-step-03", version: "1.0.0" });
  registerNotesTools(server, env.NOTES, () => handler.notify.resourcesChanged());
  registerNotesResources(server, env.NOTES);
  registerNotesPrompts(server);
  return server;
}

// Created ONCE at module level. That matters now: notify only reaches the
// subscriptions/listen streams this same handler holds, and only in this
// isolate. Another copy of the Worker has its own streams, so a client
// listening there is not told. That is fine here, because the notification
// is only a hint to re-fetch the list; nothing depends on it arriving.
const handler = createMcpHandler(createServer, { route: "/mcp" });

export default {
  fetch(request, env, ctx) {
    return handler(request, env, ctx);
  },
} satisfies ExportedHandler<Env>;
