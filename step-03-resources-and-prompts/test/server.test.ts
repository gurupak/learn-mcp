import { exports } from "cloudflare:workers";
import { describe, expect, it } from "vitest";

// What a tools/call reply looks like. `result` is there when the tool ran
// (even if it returned isError); `error` is there when the request itself failed,
// for example an unknown tool name.
type Reply = {
  id: number;
  result?: {
    isError?: boolean;
    content: { type: string; text: string }[];
    structuredContent?: Record<string, any>; // any: each tool has its own shape
  };
  error?: { code: number; message: string };
};

// Sends one MCP request to our Worker, the way a 2026-07-28 client does:
// no session, so every request carries its protocol version and capabilities.
async function callTool(name: string, args: Record<string, unknown>, id = 1): Promise<Reply> {
  // cf's generated types say the default export might be missing.
  // If it ever is, fail loudly here instead of with a confusing error later.
  if (!exports.default) throw new Error("The Worker has no default export");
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
  return (await response.json()) as Reply;
}

// The text of a successful tool result. Fails the test with a clear message
// if the tool errored, instead of "cannot read properties of undefined".
function textOf(reply: Reply): string {
  expect(reply.error, JSON.stringify(reply.error)).toBeUndefined();
  expect(reply.result?.isError, reply.result?.content[0]?.text).not.toBe(true);
  return reply.result!.content[0].text;
}

// Reads the new note's ID from create_note's structured output:
// no regex on the text needed any more.
function idFrom(reply: Reply): string {
  textOf(reply); // fails clearly if the tool errored
  return reply.result!.structuredContent!.note.id;
}

describe("step 02 notes tools", () => {
  it("creates a note, then gets it back and lists it", async () => {
    const id = idFrom(await callTool("create_note", { title: "Call with Ali", body: "Price list by Friday", kind: "call" }));

    expect(textOf(await callTool("get_note", { id }))).toContain("Price list by Friday");
    expect(textOf(await callTool("list_notes", {}))).toContain(id);
  });

  it("deletes a note, and a second delete says it is not found", async () => {
    const id = idFrom(await callTool("create_note", { title: "Temp", body: "Delete me" }));

    expect(textOf(await callTool("delete_note", { id }))).toContain(`Deleted note ${id}`);

    const again = await callTool("delete_note", { id });
    expect(again.result?.isError).toBe(true);
    expect(again.result?.content[0].text).toContain("list_notes"); // tells the model what to do next
  });

  it("returns structured content and annotations", async () => {
    const reply = await callTool("create_note", { title: "Structured", body: "Check the JSON" });
    expect(reply.result?.structuredContent?.note).toMatchObject({ title: "Structured", kind: "other" });

    const list = await callTool("list_notes", { limit: 1 });
    expect(list.result?.structuredContent?.notes).toHaveLength(1);
  });

  it("rejects bad input before the tool runs", async () => {
    const badId = await callTool("get_note", { id: "hello" });
    expect(badId.result?.isError).toBe(true);
    expect(badId.result?.content[0].text).toContain("call list_notes"); // our own message, not just "Invalid UUID"
    expect((await callTool("create_note", { title: "", body: "x" })).result?.isError).toBe(true);
    expect((await callTool("create_note", { title: "x", body: "x", kind: "phone" })).result?.isError).toBe(true);
  });

  // The statelessness check: 20 creates at the same time. Each must get its
  // own ID back, and every note must then be readable from storage.
  it("keeps 20 concurrent creates apart", async () => {
    const titles = Array.from({ length: 20 }, (_, i) => `note-${i}`);

    // Start all 20 calls first (no await inside map), then wait for all of them.
    const replies = await Promise.all(titles.map((title, i) => callTool("create_note", { title, body: title }, i + 1)));
    const ids = replies.map((reply) => idFrom(reply));

    expect(new Set(ids).size).toBe(20); // no two calls got the same note
    for (const [i, id] of ids.entries()) {
      expect(textOf(await callTool("get_note", { id }))).toContain(`Title: ${titles[i]}`);
    }
  });
});
