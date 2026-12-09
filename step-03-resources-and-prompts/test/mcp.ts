import { exports } from "cloudflare:workers";

// Sends one JSON-RPC request to /mcp the way a 2026-07-28 client does:
// no session and no initialize handshake. Every request carries the
// protocol version and the client's capabilities in its _meta, and the
// method (and tool name) are repeated in headers for load balancers.
export async function mcp(method: string, params: Record<string, unknown> = {}, id = 1) {
  const headers: Record<string, string> = {
    "content-type": "application/json",
    accept: "application/json, text/event-stream",
    "mcp-protocol-version": "2026-07-28",
    "mcp-method": method,
    // Calling the Worker directly skips the network, so set the Host header
    // the handler checks against its allowed hostnames.
    host: "localhost",
  };
  // Calls that name one thing repeat that name in the Mcp-Name header.
  if (method === "tools/call" || method === "prompts/get") headers["mcp-name"] = String(params.name);
  if (method === "resources/read") headers["mcp-name"] = String(params.uri);

  const response = await exports.default.fetch("http://localhost/mcp", {
    method: "POST",
    headers,
    body: JSON.stringify({
      jsonrpc: "2.0",
      id,
      method,
      params: {
        ...params,
        _meta: {
          "io.modelcontextprotocol/protocolVersion": "2026-07-28",
          "io.modelcontextprotocol/clientCapabilities": {},
          "io.modelcontextprotocol/clientInfo": { name: "vitest", version: "1.0.0" },
        },
      },
    }),
  });
  const text = await response.text();
  // The handler may answer as plain JSON or as one server-sent event.
  const json = text.startsWith("{") ? text : text.split("\n").find((l) => l.startsWith("data: "))!.slice(6);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any -- test helper: callers check the shape
  return JSON.parse(json) as { id: number; result?: any; error?: { code: number; message: string } };
}

export function textOf(reply: Awaited<ReturnType<typeof mcp>>): string {
  return reply.result.content[0].text;
}
