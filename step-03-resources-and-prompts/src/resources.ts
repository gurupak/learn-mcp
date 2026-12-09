// Notes as resources: read-only data the user or the host app chooses to
// attach to a chat (the model picks tools; the app or user picks resources).
import { ResourceNotFoundError, ResourceTemplate, type McpServer } from "@modelcontextprotocol/server";
import { getNote, listNotes } from "./notes";

export function registerNotesResources(server: McpServer, kv: KVNamespace): void {
  server.registerResource(
    "note",
    // One template covers every note: note://n_k3j9x2ab01, note://n_..., ...
    new ResourceTemplate("note://{id}", {
      // resources/list: the first 50 notes, so a client can show a picker.
      list: async () => {
        const { notes } = await listNotes(kv, { limit: 50 });
        return {
          resources: notes.map((n) => ({
            uri: `note://${n.id}`,
            name: n.id,
            title: n.title,
            description: n.tags.length ? `Tags: ${n.tags.join(", ")}` : undefined,
            mimeType: "text/markdown",
          })),
        };
      },
    }),
    {
      title: "Note",
      description: "One saved note, as Markdown: its title, tags and full text.",
      mimeType: "text/markdown",
    },
    // resources/read: the note's text.
    async (uri, { id }) => {
      const note = await getNote(kv, String(id));
      // The SDK sends this as -32602 (Invalid params), which the 2026-07-28 spec
      // requires for a resource that does not exist (older servers used -32002).
      if (!note) throw new ResourceNotFoundError(uri.href, `No note has the ID ${id}.`);
      const tags = note.tags.length ? `\n\nTags: ${note.tags.join(", ")}` : "";
      return {
        contents: [{ uri: uri.href, mimeType: "text/markdown", text: `# ${note.title}\n\n${note.body}${tags}` }],
      };
    },
  );
}
