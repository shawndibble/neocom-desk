import { describe, expect, it } from 'vitest';
import { storeHostIds, storeOwnerIds } from './storeHosts';

const NEXUS_FREENET = 1000513;
const DED = 1000137;
const AMARR_NAVY = 1000084;

describe('storeHostIds', () => {
  it('names the corporations whose stations carry an event store', () => {
    expect(storeHostIds(NEXUS_FREENET)).toEqual(expect.arrayContaining([DED, AMARR_NAVY]));
  });

  it('is empty for an ordinary store', () => {
    expect(storeHostIds(AMARR_NAVY)).toEqual([]);
  });
});

describe('storeOwnerIds', () => {
  it('holds the store itself and its hosts', () => {
    const owners = storeOwnerIds(NEXUS_FREENET);
    expect(owners.has(NEXUS_FREENET)).toBe(true);
    expect(owners.has(DED)).toBe(true);
    expect(storeOwnerIds(AMARR_NAVY)).toEqual(new Set([AMARR_NAVY]));
  });
});
