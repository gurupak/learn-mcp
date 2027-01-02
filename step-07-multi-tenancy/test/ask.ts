import { exports } from "cloudflare:workers";

type Person = { token: string };

// Sends one MCP request as this person.
export async function ask(person: Person, method: string, params: Record<string, unknown> = {}) {
  const name = params.name ?? params.uri;
  const response = await exports.default!.fetch("http://localhost/mcp", {
    method: "POST",
    headers: {
      "content-type": "application/json",
      accept: "application/json, text/event-stream",
      authorization: `Bearer ${person.token}`,
      "mcp-protocol-version": "2026-07-28",
      "mcp-method": method,
      ...(name ? { "mcp-name": String(name) } : {}),
      host: "localhost",
    },
    body: JSON.stringify({
      jsonrpc: "2.0",
      id: 1,
      method,
      params: {
        ...params,
        _meta: {
          "io.modelcontextprotocol/protocolVersion": "2026-07-28",
          "io.modelcontextprotocol/clientCapabilities": {},
        },
      },
    }),
  });
  // any: each method has its own result shape, and we only check a few fields.
  return (await response.json()) as { result?: any; error?: { code: number } };
}

export const useTool = async (person: Person, name: string, args: Record<string, unknown> = {}) =>
  (await ask(person, "tools/call", { name, arguments: args })).result;
