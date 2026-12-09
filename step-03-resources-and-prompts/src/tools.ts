// The notes tools. Names, descriptions and schemas are written for the model:
// they are how it decides which tool to call and with what arguments.
import type { McpServer } from "@modelcontextprotocol/server";
import { z } from "zod";
import { createNote, deleteNote, getNote, listNotes, NoteSchema, NoteSummarySchema } from "./notes";

const NoteId = z
  .string()
  .regex(/^n_[a-z0-9]{10}$/, "A note ID looks like n_ followed by 10 letters or digits")
  .describe("The note's ID, as returned by list_notes or create_note, e.g. \"n_k3j9x2ab01\"");

const Tag = z
  .string()
  .trim()
  .toLowerCase()
  .regex(/^[a-z0-9-]{1,30}$/, "Tags are 1 to 30 lowercase letters, digits or dashes");

// A tool error the model can read and recover from, instead of a thrown one.
function toolError(message: string) {
  return { isError: true, content: [{ type: "text" as const, text: message }] };
}

// onNotesChanged is called after a note is created or deleted, so the server
// can tell subscribed clients that the list of note resources changed.
export function registerNotesTools(server: McpServer, kv: KVNamespace, onNotesChanged: () => void): void {
  server.registerTool(
    "list_notes",
    {
      title: "List notes",
      description:
        "List the user's saved notes, newest last, showing each note's ID, title, tags and date (not the full text). " +
        "Use this to find a note before reading or deleting it, or when the user asks what notes they have. " +
        "Pass a tag to show only notes with that tag. If nextCursor is returned, call again with it for the next page.",
      inputSchema: z.object({
        tag: Tag.optional().describe("Only list notes with this tag, e.g. \"customers\""),
        limit: z.number().int().min(1).max(50).default(20).describe("How many notes to return, 1 to 50"),
        cursor: z.string().max(500).optional().describe("The nextCursor from a previous list_notes call"),
      }),
      outputSchema: z.object({
        notes: z.array(NoteSummarySchema),
        nextCursor: z.string().optional(),
      }),
      annotations: { readOnlyHint: true, openWorldHint: false },
    },
    async ({ tag, limit, cursor }) => {
      const result = await listNotes(kv, { tag, limit, cursor });
      // The tag filter runs on one page of keys, so an empty page with a
      // nextCursor only means "none here yet", not "none at all".
      const text =
        result.notes.length === 0
          ? result.nextCursor
            ? "No matching notes on this page."
            : tag ? `No notes are tagged "${tag}".` : "There are no notes yet."
          : `${result.notes.length} note(s):\n` + result.notes.map((n) => `- ${n.id}: ${n.title}`).join("\n");
      return {
        content: [{ type: "text", text: result.nextCursor ? `${text}\n(More notes: call again with the cursor.)` : text }],
        structuredContent: result,
      };
    },
  );

  server.registerTool(
    "get_note",
    {
      title: "Read a note",
      description:
        "Read one note in full (title, text, tags and date) by its ID. " +
        "Use this when the user wants to see what a note says. If you don't know the ID, call list_notes first.",
      inputSchema: z.object({ id: NoteId }),
      outputSchema: NoteSchema,
      annotations: { readOnlyHint: true, openWorldHint: false },
    },
    async ({ id }) => {
      const note = await getNote(kv, id);
      if (!note) return toolError(`No note has the ID ${id}. Call list_notes to see the IDs that exist.`);
      return {
        content: [{ type: "text", text: `${note.title}\n\n${note.body}` }],
        structuredContent: note,
      };
    },
  );

  server.registerTool(
    "create_note",
    {
      title: "Save a note",
      description:
        "Save a new note with a short title, the note's text and optional tags. " +
        "Use this when the user asks you to remember, save, write down or jot something. Returns the new note with its ID.",
      inputSchema: z.object({
        title: z.string().trim().min(1).max(120).describe("A short title, e.g. \"Call Ali about the March order\""),
        body: z.string().trim().min(1).max(5000).describe("The note's full text"),
        tags: z.array(Tag).max(10).default([]).describe("Up to 10 tags, e.g. [\"customers\", \"follow-up\"]"),
      }),
      outputSchema: NoteSchema,
      annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false },
    },
    async (input) => {
      const note = await createNote(kv, input);
      onNotesChanged();
      return {
        content: [{ type: "text", text: `Saved "${note.title}" as ${note.id}.` }],
        structuredContent: note,
      };
    },
  );

  server.registerTool(
    "delete_note",
    {
      title: "Delete a note",
      description:
        "Permanently delete one note by its ID. This cannot be undone, so only use it when the user clearly asks to delete " +
        "or remove that note. If you don't know the ID, call list_notes first.",
      inputSchema: z.object({ id: NoteId }),
      outputSchema: z.object({ id: z.string(), deleted: z.boolean() }),
      // destructiveHint tells hosts to ask the user before running it.
      annotations: { readOnlyHint: false, destructiveHint: true, idempotentHint: true, openWorldHint: false },
    },
    async ({ id }) => {
      const deleted = await deleteNote(kv, id);
      if (!deleted) return toolError(`No note has the ID ${id}, so nothing was deleted. Call list_notes to check the ID.`);
      onNotesChanged();
      return {
        content: [{ type: "text", text: `Deleted note ${id}.` }],
        structuredContent: { id, deleted },
      };
    },
  );
}
