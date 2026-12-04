import { describe, expect, it } from 'vitest';
import { parseFwStats, sumFwBuckets, type FwStats } from './factionWarfare';

const RAW = {
  faction_id: 500001,
  enlisted_on: '2026-05-01T10:00:00Z',
  current_rank: 3,
  highest_rank: 4,
  kills: { yesterday: 2, last_week: 9, total: 120 },
  victory_points: { yesterday: 40, last_week: 310, total: 5200 },
};

describe('parseFwStats', () => {
  it('maps an enlisted Character', () => {
    expect(parseFwStats(RAW)).toEqual({
      factionId: 500001,
      enlistedOnMs: Date.parse('2026-05-01T10:00:00Z'),
      currentRank: 3,
      highestRank: 4,
      kills: { yesterday: 2, lastWeek: 9, total: 120 },
      victoryPoints: { yesterday: 40, lastWeek: 310, total: 5200 },
    });
  });

  it('returns null for a Character with no faction (zero counts only)', () => {
    expect(
      parseFwStats({
        kills: { yesterday: 0, last_week: 0, total: 0 },
        victory_points: { yesterday: 0, last_week: 0, total: 0 },
      })
    ).toBeNull();
  });

  it('leaves missing rank and date as null and bad counts as 0', () => {
    const stats = parseFwStats({
      faction_id: 500002,
      enlisted_on: 'nope',
      kills: { yesterday: Number.NaN, last_week: -1, total: 5 },
      victory_points: { yesterday: 1, last_week: 2, total: 3 },
    });
    expect(stats).toMatchObject({
      enlistedOnMs: null,
      currentRank: null,
      highestRank: null,
      kills: { yesterday: 0, lastWeek: 0, total: 5 },
    });
  });
});

describe('parseFwStats guards', () => {
  it('reads a missing bucket as zeros', () => {
    expect(parseFwStats({ faction_id: 500001 })).toMatchObject({
      kills: { yesterday: 0, lastWeek: 0, total: 0 },
      victoryPoints: { yesterday: 0, lastWeek: 0, total: 0 },
    });
  });

  it('treats a non-integer faction_id as not enlisted', () => {
    expect(parseFwStats({ ...RAW, faction_id: 1.5 })).toBeNull();
  });
});

describe('sumFwBuckets', () => {
  it('adds each bucket across Characters', () => {
    const a = parseFwStats(RAW) as FwStats;
    const b = parseFwStats({ ...RAW, faction_id: 500002 }) as FwStats;
    expect(sumFwBuckets([a, b], 'victoryPoints')).toEqual({
      yesterday: 80,
      lastWeek: 620,
      total: 10400,
    });
    expect(sumFwBuckets([], 'kills')).toEqual({ yesterday: 0, lastWeek: 0, total: 0 });
  });
});
