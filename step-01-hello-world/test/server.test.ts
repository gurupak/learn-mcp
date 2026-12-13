import { exports } from "cloudflare:workers";
import { describe, expect, it } from "vitest";

// Sends one MCP request to our Worker, the way a 2026-07-28 client does:
// no session, so every request carries its protocol version and capabilities.
async function callTool(name: string, args: Record<string, unknown>, id: number) {
  const response = await exports.default.fetch("http://localhost/mcp", {
    method: "POST",
    headers: {
      "content-type": "application/json",
      accept: "application/json, text/event-stream",
      "mcp-protocol-version": "2026-07-28",
      "mcp-method": "tools/call",
      "mcp-name": name,
      host: "localhost", // the handler checks the Host header
    },
    body: JSON.stringify({
      jsonrpc: "2.0",
      id,
      method: "tools/call",
      params: {
        name,
        arguments: args,
        _meta: {
          "io.modelcontextprotocol/protocolVersion": "2026-07-28",
          "io.modelcontextprotocol/clientCapabilities": {},
        },
      },
    }),
  });
  // await: reading the body is slow work too, so it returns a Promise.
  return (await response.json()) as { id: number; result: { content: { text: string }[] } };
}

describe("step 01 server", () => {
  it("greets by name", async () => {
    const reply = await callTool("greet", { name: "Ayesha" }, 1);
    expect(reply.result.content[0].text).toBe("Hello, Ayesha! Welcome to Stockroom.");
  });

  // The statelessness check: 20 calls at the same time,
  // and each one must get back its own name, never someone else's.
  it("keeps 20 concurrent calls apart", async () => {
    const names = Array.from({ length: 20 }, (_, i) => `user-${i}`);

    // Start all 20 calls first (no await inside map), then wait for all of them.
    const replies = await Promise.all(names.map((name, i) => callTool("greet", { name }, i + 1)));

    replies.forEach((reply, i) => {
      expect(reply.id).toBe(i + 1);
      expect(reply.result.content[0].text).toBe(`Hello, ${names[i]}! Welcome to Stockroom.`);
    });
  });
});
