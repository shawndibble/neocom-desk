import { describe, expect, it } from 'vitest';
import { LAWLESS_STALE_AFTER_MS, parseFreshLawless } from './lawless';

const NOW = Date.UTC(2026, 9, 7, 12, 0, 0);

describe('parseFreshLawless', () => {
  it('returns the listed systems while the snapshot is fresh', () => {
    const doc = { systemIds: [30045339, 30045341], updatedAt: NOW - 5 * 60_000 };
    expect(parseFreshLawless(doc, NOW)).toEqual([30045339, 30045341]);
  });

  it('still counts a snapshot exactly at the limit', () => {
    const doc = { systemIds: [1], updatedAt: NOW - LAWLESS_STALE_AFTER_MS };
    expect(parseFreshLawless(doc, NOW)).toEqual([1]);
  });

  it('shows nothing once the snapshot is past the limit', () => {
    const doc = { systemIds: [1], updatedAt: NOW - LAWLESS_STALE_AFTER_MS - 1 };
    expect(parseFreshLawless(doc, NOW)).toBeNull();
  });

  it('shows nothing for a missing snapshot', () => {
    expect(parseFreshLawless(null, NOW)).toBeNull();
    expect(parseFreshLawless(undefined, NOW)).toBeNull();
  });

  it('shows nothing for a malformed snapshot', () => {
    expect(parseFreshLawless({ systemIds: 'x', updatedAt: NOW }, NOW)).toBeNull();
    expect(parseFreshLawless({ systemIds: [1] }, NOW)).toBeNull();
    expect(parseFreshLawless({ systemIds: [1], updatedAt: 'now' }, NOW)).toBeNull();
  });

  it('drops entries that are not system ids', () => {
    const doc = { systemIds: [1, 'x', null, 2.5, 3], updatedAt: NOW };
    expect(parseFreshLawless(doc, NOW)).toEqual([1, 3]);
  });

  it('reads a snapshot a little ahead of a slow client clock', () => {
    const doc = { systemIds: [1], updatedAt: NOW + 30_000 };
    expect(parseFreshLawless(doc, NOW)).toEqual([1]);
  });

  it('shows nothing for a snapshot dated far in the future', () => {
    const doc = { systemIds: [1], updatedAt: NOW + 60 * 60_000 };
    expect(parseFreshLawless(doc, NOW)).toBeNull();
  });
});
