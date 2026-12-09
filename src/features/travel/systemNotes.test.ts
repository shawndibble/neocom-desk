import { describe, expect, it } from 'vitest';
import {
  SYSTEM_NOTE_MAX_LENGTH,
  noteFirstLine,
  noteHeadline,
  parseSystemNotes,
  withSystemNote,
} from './systemNotes';

describe('parseSystemNotes', () => {
  it('keeps well-formed notes', () => {
    const raw = { '30002813': { text: 'gate camp seen', updatedAt: 1000 } };
    expect(parseSystemNotes(raw)).toEqual({
      30002813: { text: 'gate camp seen', updatedAt: 1000 },
    });
  });

  it('drops malformed entries', () => {
    const raw = {
      '30002813': { text: 'ok', updatedAt: 5 },
      abc: { text: 'bad id', updatedAt: 5 },
      '-4': { text: 'negative', updatedAt: 5 },
      '30000142': { text: 12, updatedAt: 5 },
      '30000144': { text: 'no date' },
      '30000145': { text: '', updatedAt: 5 },
      '30000146': null,
    };
    expect(Object.keys(parseSystemNotes(raw))).toEqual(['30002813']);
  });

  it('truncates text past the cap', () => {
    const parsed = parseSystemNotes({
      '30002813': { text: 'x'.repeat(SYSTEM_NOTE_MAX_LENGTH + 20), updatedAt: 5 },
    });
    expect(parsed[30002813].text).toHaveLength(SYSTEM_NOTE_MAX_LENGTH);
  });

  it('keeps a known color and drops an unknown one without losing the note', () => {
    expect(
      parseSystemNotes({
        '1': { text: 'a', updatedAt: 1, color: 'pink' },
        '2': { text: 'b', updatedAt: 1, color: 'chartreuse' },
        '3': { text: 'c', updatedAt: 1, color: 7 },
      })
    ).toEqual({
      1: { text: 'a', updatedAt: 1, color: 'pink' },
      2: { text: 'b', updatedAt: 1 },
      3: { text: 'c', updatedAt: 1 },
    });
  });

  it('reads anything that is not an object as no notes', () => {
    expect(parseSystemNotes([1, 2])).toEqual({});
    expect(parseSystemNotes(null)).toEqual({});
    expect(parseSystemNotes('x')).toEqual({});
  });
});

describe('withSystemNote', () => {
  it('adds a trimmed note stamped with the time', () => {
    expect(withSystemNote({}, 30002813, '  safe spot  ', 42)).toEqual({
      30002813: { text: 'safe spot', updatedAt: 42 },
    });
  });

  it('caps the text', () => {
    const next = withSystemNote({}, 1, 'y'.repeat(SYSTEM_NOTE_MAX_LENGTH + 5), 1);
    expect(next[1].text).toHaveLength(SYSTEM_NOTE_MAX_LENGTH);
  });

  it('deletes the note when the text is empty', () => {
    const notes = { 1: { text: 'a', updatedAt: 1 }, 2: { text: 'b', updatedAt: 1 } };
    expect(withSystemNote(notes, 1, '   ', 9)).toEqual({ 2: { text: 'b', updatedAt: 1 } });
  });

  it('returns the same object when nothing changed, so the date stays put', () => {
    const notes = { 1: { text: 'a', updatedAt: 1 } };
    expect(withSystemNote(notes, 1, 'a', 99)).toBe(notes);
    expect(withSystemNote(notes, 2, '', 99)).toBe(notes);
  });
});

describe('withSystemNote color', () => {
  it('adds a note with a color', () => {
    expect(withSystemNote({}, 1, 'hi', 5, 'teal')).toEqual({
      1: { text: 'hi', updatedAt: 5, color: 'teal' },
    });
  });

  it('keeps the color when only the text changes, and the date when only the color does', () => {
    const notes = { 1: { text: 'a', updatedAt: 1, color: 'teal' as const } };
    expect(withSystemNote(notes, 1, 'b', 9)).toEqual({
      1: { text: 'b', updatedAt: 9, color: 'teal' },
    });
    expect(withSystemNote(notes, 1, 'a', 9, 'pink')).toEqual({
      1: { text: 'a', updatedAt: 1, color: 'pink' },
    });
  });

  it('clears a color with null, and returns the same object when nothing changed', () => {
    const notes = { 1: { text: 'a', updatedAt: 1, color: 'teal' as const } };
    expect(withSystemNote(notes, 1, 'a', 9, null)).toEqual({ 1: { text: 'a', updatedAt: 1 } });
    expect(withSystemNote(notes, 1, 'a', 9, 'teal')).toBe(notes);
  });

  it('drops the color with the note when the text is emptied', () => {
    const notes = { 1: { text: 'a', updatedAt: 1, color: 'teal' as const } };
    expect(withSystemNote(notes, 1, '', 9)).toEqual({});
  });
});

describe('noteFirstLine', () => {
  it('returns the first non-empty line', () => {
    expect(noteFirstLine('\nfirst\nsecond')).toBe('first');
  });
});

describe('noteHeadline', () => {
  it('keeps a short first line whole and clips a long one by character, never mid-emoji', () => {
    expect(noteHeadline('\ncamp\nmore', 10)).toBe('camp');
    expect(noteHeadline('abcdefghijkl', 5)).toBe('abcd…');
    expect(noteHeadline('😀😀😀😀😀😀', 4)).toBe('😀😀😀…');
  });
});
