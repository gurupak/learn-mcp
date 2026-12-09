// The notes store: every read and write goes through these functions, so
// the tools never touch KV keys directly.
//
// Each note is one KV entry at key "note:<id>". The value is the whole note
// as JSON; the metadata holds the title, tags and date, so list_notes can
// show a page of notes with ONE KV list call instead of one read per note.
import { z } from "zod";

export const NoteSchema = z.object({
  id: z.string().describe("The note's ID, e.g. \"n_k3j9x2\""),
  title: z.string(),
  body: z.string(),
  tags: z.array(z.string()),
  createdAt: z.string().describe("When the note was created, ISO 8601 in UTC"),
});
export type Note = z.infer<typeof NoteSchema>;

export const NoteSummarySchema = NoteSchema.omit({ body: true });
export type NoteSummary = z.infer<typeof NoteSummarySchema>;

const PREFIX = "note:";

function newId(): string {
  // Short, URL-safe and random: no counter, because there is no shared memory
  // between copies of the Worker to keep a counter in.
  return "n_" + crypto.randomUUID().replaceAll("-", "").slice(0, 10);
}

export async function createNote(kv: KVNamespace, input: { title: string; body: string; tags: string[] }): Promise<Note> {
  const note: Note = { id: newId(), ...input, createdAt: new Date().toISOString() };
  const summary: NoteSummary = { id: note.id, title: note.title, tags: note.tags, createdAt: note.createdAt };
  await kv.put(PREFIX + note.id, JSON.stringify(note), { metadata: summary });
  return note;
}

export async function getNote(kv: KVNamespace, id: string): Promise<Note | null> {
  const raw = await kv.get(PREFIX + id, "json");
  return raw === null ? null : NoteSchema.parse(raw);
}

export async function deleteNote(kv: KVNamespace, id: string): Promise<boolean> {
  // KV delete succeeds even for a missing key, so check first to report it.
  const exists = (await kv.get(PREFIX + id)) !== null;
  if (exists) await kv.delete(PREFIX + id);
  return exists;
}

export async function listNotes(
  kv: KVNamespace,
  options: { limit: number; cursor?: string; tag?: string },
): Promise<{ notes: NoteSummary[]; nextCursor?: string }> {
  const page = await kv.list<NoteSummary>({ prefix: PREFIX, limit: options.limit, cursor: options.cursor });
  let notes = page.keys.flatMap((key) => (key.metadata ? [key.metadata] : []));
  if (options.tag) notes = notes.filter((n) => n.tags.includes(options.tag!));
  return { notes, nextCursor: page.list_complete ? undefined : page.cursor };
}
