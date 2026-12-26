export type Note = { title: string; body: string };

export function localDay(date: Date) {
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${date.getFullYear()}-${month}-${day}`;
}

export function dayTitle(day: string) {
  const [year, month, date] = day.slice(0, 10).split('-');
  return `${year}年${Number(month)}月${Number(date)}日`;
}

// The first note keeps the original date-only key for existing records.
export function newNoteId(notes: Record<string, Note>, date: Date) {
  const day = localDay(date);
  let latest = notes[day] ? 1n : 0n;
  for (const key of Object.keys(notes)) {
    if (!key.startsWith(day + ':')) continue;
    const suffix = BigInt(key.slice(11));
    if (suffix > latest) latest = suffix;
  }
  return latest ? day + ':' + (latest + 1n) : day;
}

export function uniqueTitle(notes: Record<string, Note>, id: string, title: string) {
  const base = title.trim() || dayTitle(id);
  const taken = new Set(Object.keys(notes)
    .filter(key => key !== id)
    .map(key => notes[key].title.trim() || dayTitle(key)));
  if (!taken.has(base)) return base;
  let index = 1;
  while (taken.has(base + '(' + index + ')')) index++;
  return base + '(' + index + ')';
}

export function noteForDay(notes: Record<string, Note>, day: string) {
  return notes[day] ?? { title: uniqueTitle(notes, day, ''), body: '' };
}

export function parseNotes(raw: string | null): Record<string, Note> {
  if (raw === null) return {};
  const notes = JSON.parse(raw);
  if (!notes || typeof notes !== 'object' || Array.isArray(notes) ||
      !Object.entries(notes).every(([day, note]) =>
        /^\d{4}-\d{2}-\d{2}(?::[1-9]\d*)?$/.test(day) && note && typeof note === 'object' &&
        'title' in note && typeof note.title === 'string' &&
        'body' in note && typeof note.body === 'string')) {
    throw new Error('Invalid notes');
  }
  return notes;
}

export function removeLastCharacter(title: string) {
  if (typeof Intl.Segmenter === 'function') {
    const segments = new Intl.Segmenter('ja', { granularity: 'grapheme' }).segment(title);
    const last = segments.containing(title.length - 1);
    return last ? title.slice(0, last.index) : '';
  }
  const characters = Array.from(title);
  characters.pop();
  return characters.join('');
}
