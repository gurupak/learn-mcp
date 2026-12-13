import { McpServer } from "@modelcontextprotocol/server";
import { createMcpHandler } from "agents/mcp/server";
import { z } from "zod";

// The factory: builds a brand-new MCP server for ONE request.
// The handler calls it on every request, so no request ever shares
// a server (or its data) with another.
function createServer(): McpServer {
  const server = new McpServer({ name: "learn-mcp-step-01", version: "1.0.0" });

  // Tool 1: greet. The model reads the name, description and input schema
  // to decide when to call it, so write them for the model.
  server.registerTool(
    "greet",
    {
      title: "Greet someone",
      description:
        "Say hello to a person by name. Use this when the user asks you to greet, welcome or say hi to someone.",
      // Zod schema: gives the TypeScript type, the runtime check and the JSON Schema.
      inputSchema: z.object({
        name: z.string().trim().min(1).max(100).describe('The person\'s name, e.g. "Ayesha"'),
      }),
      // Hints for the client: this tool only reads, and touches nothing outside.
      annotations: { readOnlyHint: true, openWorldHint: false },
    },
    // async: a tool handler always returns a Promise of its result.
    async ({ name }) => ({
      content: [{ type: "text", text: `Hello, ${name}! Welcome to Stockroom.` }],
    }),
  );

  // Tool 2: get_time, with an optional time zone.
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
          .describe('An IANA time zone such as "Asia/Karachi" or "Europe/London". Defaults to UTC.'),
      }),
      annotations: { readOnlyHint: true, openWorldHint: false },
    },
    async ({ timezone = "UTC" }) => {
      try {
        const time = new Intl.DateTimeFormat("en-GB", {
          dateStyle: "full",
          timeStyle: "long",
          timeZone: timezone, // throws if the zone name is not real
        }).format(new Date());
        return { content: [{ type: "text", text: `It is ${time} in ${timezone}.` }] };
      } catch {
        // A clear, recoverable error the model can fix and retry, instead of a crash.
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

// The handler: created ONCE when the Worker starts. It holds no request
// data; it only knows to answer /mcp by calling the factory above.
const handler = createMcpHandler(createServer, { route: "/mcp" });

// Every HTTP request to the Worker arrives here.
export default {
  fetch(request, env, ctx) {
    return handler(request, env, ctx);
  },
} satisfies ExportedHandler<Env>;
