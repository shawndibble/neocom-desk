import { describe, expect, it } from 'vitest';
import { EMPTY_ATTENDANCE } from './attendance';
import { fleetStats, hasFleetStats } from './stats';
import { opFixture, signUpFixture } from './testOps';

const DAY = 86_400_000;
const NOW = 200 * DAY;
const MIN = 60_000;

function done(id: string, daysAgo: number, pilots: number[], signedUp: number[] = []) {
  const from = NOW - daysAgo * DAY;
  return opFixture({
    id,
    startedAt: from,
    endedAt: from + 60 * MIN,
    signUps: signedUp.map((p) => signUpFixture(p)),
    attendance: {
      ...EMPTY_ATTENDANCE,
      pilots: pilots.map((characterId) => ({
        characterId,
        spans: [{ from, to: from + 60 * MIN, shipTypeId: 1, systemId: 1 }],
      })),
    },
  });
}

describe('fleetStats', () => {
  const ops = [done('a', 1, [1], [1, 2]), done('b', 40, [1, 2]), done('c', 100, [3])];

  it('ranks regulars over 30 days with minutes and show rate', () => {
    const { regulars } = fleetStats(ops, NOW);
    expect(regulars).toEqual([
      {
        characterId: 1,
        ops30: 1,
        ops90: 2,
        minutes30: 60,
        showRate: 100,
        lastSeenAt: NOW - DAY + 60 * MIN,
      },
    ]);
  });

  it('calls a pilot quiet when seen in 90 days but not in 30, unless archived', () => {
    expect(fleetStats(ops, NOW).goneQuiet.map((r) => r.characterId)).toEqual([2]);
    expect(fleetStats(ops, NOW, new Set([2])).goneQuiet).toEqual([]);
  });

  it('totals the last 30 days and counts ops per boss', () => {
    const stats = fleetStats(ops, NOW);
    expect(stats.totals).toEqual({ ops: 1, pilots: 1, averageFleet: 1 });
    expect(stats.bosses).toMatchObject([
      { characterId: 1, name: 'Creator', ops: 2, averageFleet: 2 },
    ]);
  });

  it('gives each boss the share of sign-ups that turned out and the average op length', () => {
    expect(fleetStats(ops, NOW).bosses).toMatchObject([
      { showRate: 50, averageLengthMs: 60 * MIN },
    ]);
    expect(fleetStats([done('d', 1, [1])], NOW).bosses).toMatchObject([{ showRate: null }]);
  });
});

describe('hasFleetStats', () => {
  it('is true only with a finished op inside the quiet window', () => {
    expect(hasFleetStats([done('a', 90, [1])], NOW)).toBe(true);
    expect(hasFleetStats([done('a', 91, [1])], NOW)).toBe(false);
    expect(hasFleetStats([opFixture({ startedAt: NOW })], NOW)).toBe(false);
  });
});
