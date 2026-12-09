import { McpServer } from "@modelcontextprotocol/server";
import { createMcpHandler } from "agents/mcp/server";
import { env } from "cloudflare:workers";
import { registerNotesTools } from "./tools";

// Builds a brand-new MCP server for ONE request, so no request state is
// shared. The notes themselves live in KV (env.NOTES), which every copy of
// the Worker can read; the Worker's memory keeps nothing between calls.
function createServer(): McpServer {
  const server = new McpServer({ name: "learn-mcp-step-02", version: "1.0.0" });
  registerNotesTools(server, env.NOTES);
  return server;
}

// Created once when the Worker starts; it holds no request data.
const handler = createMcpHandler(createServer, { route: "/mcp" });

export default {
  fetch(request, env, ctx) {
    return handler(request, env, ctx);
  },
} satisfies ExportedHandler<Env>;
