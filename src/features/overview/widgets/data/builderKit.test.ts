import { describe, expect, it } from 'vitest';
import type { ChartModel } from '../charts/types';
import { blank, byShow, foldTail, joinNotes, sizeLadder, type Builder } from './builderKit';
import type { BuildContext } from './types';

const ctx = (show?: BuildContext['show']): BuildContext => ({
  t: (k) => k,
  now: 0,
  activeCharacterId: null,
  scopeAll: false,
  notTrainingAlert: false,
  range: 30,
  show,
});
const named =
  (summary: string): Builder =>
  () => ({ ...blank(null, {} as never), summary });

describe('byShow', () => {
  it("builds the Show's own builder, and the fallback for a Show it has none for", () => {
    const build = byShow({ flow: named('flow') }, named('fallback'));
    expect(build({}, ctx('flow')).summary).toBe('flow');
    expect(build({}, ctx('sources')).summary).toBe('fallback');
    expect(build({}, ctx()).summary).toBe('fallback');
  });
});

describe('sizeLadder, joinNotes and foldTail', () => {
  const ring: ChartModel = {
    kind: 'ring',
    fraction: 0.5,
    color: 'accent',
    centre: '1',
    lines: [],
    summary: '',
  };

  it('keeps only the sizes that have a chart, and is undefined with none', () => {
    expect(sizeLadder({ S: ring, M: null, L: undefined })).toEqual({ S: ring });
    expect(sizeLadder({ S: null })).toBeUndefined();
  });

  it('joins the notes that have text', () => {
    expect(joinNotes('a', false, '', undefined, 'b')).toBe('a b');
  });

  it('folds the tail into one item past the cap', () => {
    expect(foldTail([1, 2, 3, 4], 3, (rest) => rest.reduce((a, b) => a + b, 0))).toEqual([1, 2, 7]);
    expect(foldTail([1, 2], 3, () => 0)).toEqual([1, 2]);
  });
});
