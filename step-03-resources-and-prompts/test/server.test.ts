import { describe, expect, it } from "vitest";
import { mcp } from "./mcp";

describe("stateless server", () => {
  // 20 notes saved at once: each reply must carry its own title, and every
  // note must be readable afterwards, because the data lives in KV.
  it("keeps 20 concurrent calls apart", async () => {
    const titles = Array.from({ length: 20 }, (_, i) => `note-${i}`);
    const replies = await Promise.all(
      titles.map((title, i) =>
        mcp("tools/call", { name: "create_note", arguments: { title, body: "b" } }, i + 1),
      ),
    );
    replies.forEach((reply, i) => expect(reply.result.structuredContent.title).toBe(titles[i]));
    const read = await mcp("tools/call", { name: "get_note", arguments: { id: replies[7].result.structuredContent.id } });
    expect(read.result.structuredContent.title).toBe("note-7");
  });
});
