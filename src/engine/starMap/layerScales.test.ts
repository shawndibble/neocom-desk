import { describe, expect, it } from 'vitest';
import { contestedQuarters, incursionRoles, regionMainHolders, topHolders } from './layerScales';

describe('topHolders', () => {
  it('ranks by system count, ties by lower id, capped at the limit', () => {
    expect(topHolders([5, 5, 5, 2, 2, 9, 9, 7], 3)).toEqual([5, 2, 9]);
  });
  it('returns fewer when there are fewer', () => {
    expect(topHolders([4], 10)).toEqual([4]);
    expect(topHolders([], 10)).toEqual([]);
  });
});

describe('regionMainHolders', () => {
  it('picks the holder with most systems per region', () => {
    const map = regionMainHolders([
      { regionId: 1, allianceId: 10 },
      { regionId: 1, allianceId: 20 },
      { regionId: 1, allianceId: 20 },
      { regionId: 2, allianceId: 10 },
    ]);
    expect(map.get(1)).toBe(20);
    expect(map.get(2)).toBe(10);
  });
});

describe('contestedQuarters', () => {
  it.each([
    [0, 0],
    [0.01, 1],
    [0.25, 1],
    [0.26, 2],
    [0.5, 2],
    [0.75, 3],
    [0.9, 4],
    [1, 4],
    [1.4, 4],
  ])('%s fills %s quarters', (fraction, quarters) => {
    expect(contestedQuarters(fraction)).toBe(quarters);
  });
});

describe('incursionRoles', () => {
  const links = new Map<number, number[]>([
    [1, [2]],
    [2, [1, 3]],
    [3, [2, 4]],
    [4, [3, 5]],
    [5, [4]],
    [99, []],
  ]);
  it('stages at the staging system, headquarters farthest, near ones vanguard, rest assault', () => {
    const roles = incursionRoles(
      { staging: 1, infested: [1, 2, 3, 4, 5] },
      (id) => links.get(id) ?? []
    );
    expect(roles.get(1)).toBe('staging');
    expect(roles.get(5)).toBe('headquarters');
    expect(roles.get(2)).toBe('vanguard');
    expect(roles.get(3)).toBe('vanguard');
    expect(roles.get(4)).toBe('assault');
  });
  it('a lone staging system is only staging; unreachable is assault', () => {
    expect(incursionRoles({ staging: 1, infested: [1] }, () => []).get(1)).toBe('staging');
    const r = incursionRoles({ staging: 1, infested: [1, 2, 99] }, (id) => links.get(id) ?? []);
    expect(r.get(99)).toBe('assault');
    expect(r.get(2)).toBe('headquarters');
  });
});
