import { McpServer } from "@modelcontextprotocol/server";
import { createMcpHandler } from "agents/mcp/server";
import { z } from "zod";

// Builds a brand-new MCP server for ONE request. The handler calls this on
// every request, so nothing from one user's call can leak into another's.
function createServer(): McpServer {
  const server = new McpServer({ name: "learn-mcp-step-01", version: "1.0.0" });

  server.registerTool(
    "greet",
    {
      title: "Greet someone",
      description:
        "Say hello to a person by name. Use this when the user asks you to greet, welcome or say hi to someone.",
      inputSchema: z.object({
        name: z.string().trim().min(1).max(100).describe("The name of the person to greet, e.g. \"Ayesha\""),
      }),
      annotations: { readOnlyHint: true, openWorldHint: false },
    },
    async ({ name }) => ({
      content: [{ type: "text", text: `Hello, ${name}! Welcome to Stockroom.` }],
    }),
  );

  server.registerTool(
    "get_time",
    {
      title: "Get the current time",
      description:
        "Get the current date and time, optionally in a given time zone. Use this when the user asks what time or date it is anywhere.",
      inputSchema: z.object({
        timezone: z
          .string()
          .max(64)
          .optional()
          .describe("An IANA time zone such as \"Asia/Karachi\" or \"Europe/London\". Defaults to UTC."),
      }),
      annotations: { readOnlyHint: true, openWorldHint: false },
    },
    async ({ timezone = "UTC" }) => {
      try {
        const time = new Intl.DateTimeFormat("en-GB", {
          dateStyle: "full",
          timeStyle: "long",
          timeZone: timezone,
        }).format(new Date());
        return { content: [{ type: "text", text: `It is ${time} in ${timezone}.` }] };
      } catch {
        // A recoverable error the model can act on, instead of a crash.
        return {
          isError: true,
          content: [
            { type: "text", text: `"${timezone}" is not a valid IANA time zone. Try one like "Asia/Karachi".` },
          ],
        };
      }
    },
  );

  return server;
}

// Created once when the Worker starts. It holds no request data: it only
// knows how to answer requests at /mcp by calling the factory above.
const handler = createMcpHandler(createServer, { route: "/mcp" });

export default {
  fetch(request, env, ctx) {
    return handler(request, env, ctx);
  },
} satisfies ExportedHandler<Env>;
