import test from 'node:test';
import assert from 'node:assert/strict';
import { localDay, newNoteId, noteForDay, parseNotes, removeLastCharacter, uniqueTitle } from '../src/notes.ts';

test('a renamed note reopens by local date after storage round trip', () => {
  const day = localDay(new Date(2026, 0, 2, 0, 1));
  assert.equal(day, '2026-01-02');
  const note = noteForDay(parseNotes(null), day);
  assert.deepEqual(note, { title: '2026年1月2日', body: '' });
  note.title = 'ジャブ';
  note.body = '右手を下げない\n顎を引く';
  const notes = parseNotes(JSON.stringify({ [day]: note }));
  assert.deepEqual(noteForDay(notes, day), note);
  assert.equal(noteForDay(notes, '2026-01-03').body, '');
});

test('invalid stored notes fail to load to prevent overwriting existing data', () => {
  for (const raw of ['{', 'null', '[]', '{"2026-01-02":{"title":"練習"}}']) {
    assert.throws(() => parseNotes(raw));
  }
});

test('adding multiple notes on the same day preserves the original entry', () => {
  const date = new Date(2026, 11, 26, 23, 59);
  const notes = parseNotes('{"2026-12-26":{"title":"朝練","body":"ジャブ"}}');
  const id = newNoteId(notes, date);
  notes[id] = noteForDay(notes, id);
  assert.deepEqual(notes[id], { title: '2026年12月26日', body: '' });
  notes[id].body = 'フットワーク';
  const saved = parseNotes(JSON.stringify(notes));
  assert.equal(saved['2026-12-26'].body, 'ジャブ');
  assert.equal(saved[id].body, 'フットワーク');
  assert.ok(!(newNoteId(saved, date) in saved));
  assert.equal(newNoteId(saved, new Date(2026, 11, 27)), '2026-12-27');
});

test('new notes sort before surviving entries after a same-day deletion', () => {
  const date = new Date(2026, 11, 26);
  const notes = { '2026-12-26:2': { title: '夜練', body: '' } };
  assert.equal(newNoteId(notes, date), '2026-12-26:3');
});

test('empty notes with the default date can be saved repeatedly without overwriting', () => {
  const date = new Date(2026, 11, 26);
  const notes = {};
  for (const title of ['2026年12月26日', '2026年12月26日(1)', '2026年12月26日(2)']) {
    const id = newNoteId(notes, date);
    const draft = noteForDay(notes, id);
    assert.equal(draft.title, title);
    notes[id] = { ...draft, title: uniqueTitle(notes, id, draft.title) };
  }
  assert.equal(Object.keys(parseNotes(JSON.stringify(notes))).length, 3);
});

test('custom titles ignore the edited record and reuse the first free suffix', () => {
  const notes = {
    '2026-12-25': { title: '朝練', body: '' },
    '2026-12-26': { title: '朝練(2)', body: '' },
  };
  assert.equal(uniqueTitle(notes, '2026-12-25', '朝練'), '朝練');
  assert.equal(uniqueTitle(notes, '2026-12-27', ' 朝練 '), '朝練(1)');
  notes['2026-12-27'] = { title: '朝練(1)', body: '' };
  assert.equal(uniqueTitle(notes, '2026-12-28', '朝練'), '朝練(3)');
});

test('deleting a suffix can pass through existing titles without changing stored notes', () => {
  const day = '2026-12-26';
  const id = day + ':3';
  const notes = {
    [day]: { title: '2026年12月26日', body: '' },
    [day + ':2']: { title: '2026年12月26日(1', body: '' },
    [id]: { title: '2026年12月26日(1)', body: '' },
  };
  assert.equal(uniqueTitle(notes, id, '2026年12月26日(1'), '2026年12月26日(1(1)');
  assert.equal(uniqueTitle(notes, id, '2026年12月26日'), notes[id].title);
  assert.equal(uniqueTitle(notes, id, '2026年12月26'), '2026年12月26');
  assert.equal(uniqueTitle(notes, id, 'ミット練習'), 'ミット練習');
  assert.equal(notes[id].title, '2026年12月26日(1)');
});

test('title delete button removes one character through both duplicate names', () => {
  let title = '2026年12月26日(1)';
  for (const expected of ['2026年12月26日(1', '2026年12月26日(', '2026年12月26日', '2026年12月26']) {
    title = removeLastCharacter(title);
    assert.equal(title, expected);
  }
  assert.equal(removeLastCharacter('🥊'), '');
  assert.equal(removeLastCharacter(''), '');
});

test('large stored suffixes cannot cause an existing note to be overwritten', () => {
  const notes = { '2026-12-26:9007199254740992': { title: '練習', body: 'ジャブ' } };
  assert.equal(newNoteId(notes, new Date(2026, 11, 26)), '2026-12-26:9007199254740993');
});

test('delete preserves grapheme boundaries in Japanese and emoji', () => {
  assert.equal(removeLastCharacter('朝練か\u3099'), '朝練');
  assert.equal(removeLastCharacter('朝練🥊👍🏻'), '朝練🥊');
});
