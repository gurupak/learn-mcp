import { describe, expect, it } from "vitest";
import { mcp } from "./mcp";

const call = (name: string, args: Record<string, unknown>) => mcp("tools/call", { name, arguments: args });

describe("notes tools", () => {
  it("lists the four notes tools with the right annotations", async () => {
    const reply = await mcp("tools/list");
    const tools = Object.fromEntries(reply.result.tools.map((t: { name: string }) => [t.name, t]));
    expect(Object.keys(tools).sort()).toEqual(["create_note", "delete_note", "get_note", "list_notes"]);
    expect(tools.list_notes.annotations.readOnlyHint).toBe(true);
    expect(tools.get_note.annotations.readOnlyHint).toBe(true);
    expect(tools.delete_note.annotations.destructiveHint).toBe(true);
  });

  it("creates, lists, reads and deletes a note", async () => {
    const created = await call("create_note", { title: "Call Ali", body: "About the March order", tags: ["Customers"] });
    const note = created.result.structuredContent;
    expect(note.id).toMatch(/^n_[a-z0-9]{10}$/);
    expect(note.tags).toEqual(["customers"]); // tags are normalized to lowercase

    const listed = await call("list_notes", { tag: "customers" });
    expect(listed.result.structuredContent.notes.map((n: { id: string }) => n.id)).toContain(note.id);

    const read = await call("get_note", { id: note.id });
    expect(read.result.structuredContent.body).toBe("About the March order");

    const deleted = await call("delete_note", { id: note.id });
    expect(deleted.result.structuredContent).toEqual({ id: note.id, deleted: true });

    const gone = await call("get_note", { id: note.id });
    expect(gone.result.isError).toBe(true);
  });

  it("returns a recoverable error for an unknown note", async () => {
    const reply = await call("delete_note", { id: "n_0000000000" });
    expect(reply.result.isError).toBe(true);
    expect(reply.result.content[0].text).toContain("list_notes");
  });

  it("rejects bad input before the tool runs", async () => {
    for (const args of [{ id: "not-an-id" }, {}]) {
      const reply = await call("get_note", args);
      expect(reply.error !== undefined || reply.result?.isError === true).toBe(true);
    }
    const noTitle = await call("create_note", { title: "", body: "x" });
    expect(noTitle.error !== undefined || noTitle.result?.isError === true).toBe(true);
  });

  it("pages through notes with a cursor", async () => {
    for (let i = 0; i < 3; i++) await call("create_note", { title: `Note ${i}`, body: "text" });
    const first = await call("list_notes", { limit: 2 });
    expect(first.result.structuredContent.notes).toHaveLength(2);
    expect(first.result.structuredContent.nextCursor).toBeTruthy();
    const second = await call("list_notes", { limit: 2, cursor: first.result.structuredContent.nextCursor });
    expect(second.result.structuredContent.notes.length).toBeGreaterThan(0);
  });
});
