import { describe, expect, it } from 'vitest';
import {
  contestedQuarters,
  incursionRoles,
  OTHER_ALLIANCE_COLOR,
  regionMainHolders,
  SOV_HUES,
  sovMark,
  topHolders,
} from './layerScales';

describe('topHolders', () => {
  it('ranks by system count, ties by lower id, capped at the limit', () => {
    expect(topHolders([5, 5, 5, 2, 2, 9, 9, 7], 3)).toEqual([5, 2, 9]);
  });
  it('returns fewer when there are fewer', () => {
    expect(topHolders([4], 10)).toEqual([4]);
    expect(topHolders([], 10)).toEqual([]);
  });
  it('names twenty holders by default', () => {
    const ids = Array.from({ length: 25 }, (_, i) => i + 1);
    expect(topHolders(ids)).toHaveLength(20);
  });
});

describe('sovMark', () => {
  it('fills the ten largest with their own hue', () => {
    expect(sovMark(0)).toEqual({ hue: SOV_HUES[0], hollow: false });
    expect(sovMark(9)).toEqual({ hue: SOV_HUES[9], hollow: false });
  });
  it('rings the next ten in the same hues', () => {
    expect(sovMark(10)).toEqual({ hue: SOV_HUES[0], hollow: true });
    expect(sovMark(19)).toEqual({ hue: SOV_HUES[9], hollow: true });
  });
  it('fills every unranked alliance in the one Other alliance grey', () => {
    expect(sovMark(null)).toEqual({ hue: OTHER_ALLIANCE_COLOR, hollow: false });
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
  it('staging is staging, every other infested system is infested', () => {
    const roles = incursionRoles({ staging: 2, infested: [1, 2, 3] });
    expect(roles.get(2)).toBe('staging');
    expect(roles.get(1)).toBe('infested');
    expect(roles.get(3)).toBe('infested');
    expect(roles.has(99)).toBe(false);
  });
  it('staging outside the infested list is still staging', () => {
    const roles = incursionRoles({ staging: 5, infested: [1] });
    expect(roles.get(5)).toBe('staging');
    expect(roles.get(1)).toBe('infested');
  });
});
