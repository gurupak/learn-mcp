import { describe, expect, it } from "vitest";
import { mcp } from "./mcp";

async function saveNote(title: string, tags: string[] = []) {
  const reply = await mcp("tools/call", { name: "create_note", arguments: { title, body: `Body of ${title}`, tags } });
  return reply.result.structuredContent.id as string;
}

describe("notes as resources", () => {
  it("lists each note as a note:// resource", async () => {
    const id = await saveNote("Call Ali", ["customers"]);
    const reply = await mcp("resources/list");
    const resource = reply.result.resources.find((r: { uri: string }) => r.uri === `note://${id}`);
    expect(resource).toMatchObject({ title: "Call Ali", mimeType: "text/markdown" });
  });

  it("publishes the note://{id} template", async () => {
    const reply = await mcp("resources/templates/list");
    expect(reply.result.resourceTemplates[0].uriTemplate).toBe("note://{id}");
  });

  it("reads a note's text", async () => {
    const id = await saveNote("Restock tea", ["stock"]);
    const reply = await mcp("resources/read", { uri: `note://${id}` });
    expect(reply.result.contents[0].text).toBe("# Restock tea\n\nBody of Restock tea\n\nTags: stock");
  });

  it("answers a missing note with -32602, as the 2026-07-28 spec requires", async () => {
    const reply = await mcp("resources/read", { uri: "note://n_0000000000" });
    expect(reply.error?.code).toBe(-32602);
  });
});

describe("summarize_notes prompt", () => {
  it("is listed with an optional tag argument", async () => {
    const reply = await mcp("prompts/list");
    const prompt = reply.result.prompts.find((p: { name: string }) => p.name === "summarize_notes");
    expect(prompt.arguments).toEqual([expect.objectContaining({ name: "tag", required: false })]);
  });

  it("tells the model to use the notes tools for the tag", async () => {
    const reply = await mcp("prompts/get", { name: "summarize_notes", arguments: { tag: "customers" } });
    const text = reply.result.messages[0].content.text as string;
    expect(text).toContain('list_notes with tag "customers"');
    expect(text).toContain("get_note");
  });
});
