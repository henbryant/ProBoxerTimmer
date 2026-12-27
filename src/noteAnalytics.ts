// Only fixed event names leave the notes feature. Never pass a note or its ID.
export type NoteChange = 'note_create' | 'note_update' | 'note_delete';
type NoteEvent = 'note_list_open' | 'note_open' | 'note_new' | NoteChange;
export type TrackNote = (event: NoteEvent) => void;

export function noteTracker(
  { choice, saving, error }: { choice: boolean | null | undefined; saving: boolean; error: boolean },
  send: (event: NoteEvent) => void | Promise<void>,
): TrackNote {
  if (choice !== true || saving || error) return () => {};
  return event => {
    // Analytics failures must not interrupt navigation or a successful local save.
    void Promise.resolve().then(() => send(event)).catch(() => {});
  };
}
