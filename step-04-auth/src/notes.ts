import { env } from "cloudflare:workers";

// The kinds of note a sales rep writes. An enum means the model can only
// pick one of these, so we never get "phone call" vs "Call" vs "called".
export const NOTE_KINDS = ["call", "meeting", "email", "task", "other"] as const;
export type NoteKind = (typeof NOTE_KINDS)[number];

export type Note = {
  id: string;
  title: string;
  body: string;
  kind: NoteKind;
  createdAt: string; // ISO date, e.g. "2026-12-16T02:30:00.000Z"
};

// A short summary of a note, kept as KV *metadata* next to the key.
// list_notes reads only these, so listing never loads every note's full body.
export type NoteSummary = Pick<Note, "id" | "title" | "kind" | "createdAt">;

// Every note lives under the key "note:<id>". The prefix lets us list
// only notes, even if we store other things in this namespace later.
const PREFIX = "note:";

export async function saveNote(input: Pick<Note, "title" | "body" | "kind">): Promise<Note> {
  const note: Note = { id: crypto.randomUUID(), createdAt: new Date().toISOString(), ...input };
  const summary: NoteSummary = { id: note.id, title: note.title, kind: note.kind, createdAt: note.createdAt };

  // await: KV is a network store, so writing takes time and returns a Promise.
  await env.NOTES.put(PREFIX + note.id, JSON.stringify(note), { metadata: summary });
  return note;
}

export async function listNotes(limit: number, cursor?: string) {
  const page = await env.NOTES.list<NoteSummary>({ prefix: PREFIX, limit, cursor });
  return {
    notes: page.keys.flatMap((key) => (key.metadata ? [key.metadata] : [])),
    // KV gives a cursor only when there are more keys to read.
    nextCursor: page.list_complete ? undefined : page.cursor,
  };
}

// Returns the full note, or null if no note has this ID.
export async function getNote(id: string): Promise<Note | null> {
  // The "json" type makes KV parse the stored JSON string for us.
  return env.NOTES.get<Note>(PREFIX + id, "json");
}

// Deletes a note. Returns the note that was deleted, or null if there was none,
// so the tool can tell the model exactly what happened.
export async function deleteNote(id: string): Promise<Note | null> {
  const note = await getNote(id);
  if (!note) return null;
  await env.NOTES.delete(PREFIX + id);
  return note;
}
