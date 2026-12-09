import { describe, expect, it } from "vitest";
import { mcp, textOf } from "./mcp";

describe("step 01 server", () => {
  it("lists both tools", async () => {
    const reply = await mcp("tools/list");
    const names = reply.result.tools.map((t: { name: string }) => t.name);
    expect(names).toEqual(["greet", "get_time"]);
  });

  it("greets by name", async () => {
    const reply = await mcp("tools/call", { name: "greet", arguments: { name: "Ayesha" } });
    expect(textOf(reply)).toContain("Hello, Ayesha!");
  });

  it("rejects an empty name before the tool runs", async () => {
    const reply = await mcp("tools/call", { name: "greet", arguments: { name: "" } });
    // Either a JSON-RPC error or a tool error, but never a greeting.
    const failed = reply.error !== undefined || reply.result?.isError === true;
    expect(failed).toBe(true);
  });

  it("returns a recoverable error for a bad time zone", async () => {
    const reply = await mcp("tools/call", { name: "get_time", arguments: { timezone: "Mars/Base" } });
    expect(reply.result.isError).toBe(true);
    expect(textOf(reply)).toContain("not a valid IANA time zone");
  });

  // The statelessness check: 20 calls at once, each must get its own name back.
  // It guards the rule "build the server per request, keep nothing in module
  // scope". (With SDK v2 a shared server happens to pass this simple test too,
  // which is why the rule is enforced by code review, not only by this test.)
  it("keeps 20 concurrent calls apart", async () => {
    const names = Array.from({ length: 20 }, (_, i) => `user-${i}`);
    const replies = await Promise.all(
      names.map((name, i) => mcp("tools/call", { name: "greet", arguments: { name } }, i + 1)),
    );
    replies.forEach((reply, i) => {
      expect(reply.id).toBe(i + 1);
      expect(textOf(reply)).toBe(`Hello, ${names[i]}! Welcome to Stockroom.`);
    });
  });
});
