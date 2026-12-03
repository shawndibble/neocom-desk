import { describe, expect, it } from 'vitest';
import { bakeGroupNames } from './groupNames.mjs';

describe('bakeGroupNames', () => {
  it('maps every named group id to its English name', () => {
    expect(
      bakeGroupNames([
        { _key: 25, name: { en: 'Frigate', de: 'Fregatte' }, published: true },
        { _key: 1, name: { en: '#System' }, published: false },
        { _key: 2, name: {} },
      ])
    ).toEqual({ 1: '#System', 25: 'Frigate' });
  });
});
