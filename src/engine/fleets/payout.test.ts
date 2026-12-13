import { describe, expect, it } from 'vitest';
import { EMPTY_ATTENDANCE } from './attendance';
import { payoutPilots } from './payout';
import { opFixture } from './testOps';

const MIN = 60_000;

const op = (minutes: number[]) =>
  opFixture({
    attendance: {
      ...EMPTY_ATTENDANCE,
      pilots: minutes.map((m, i) => ({
        characterId: i + 1,
        spans: [{ from: 0, to: m * MIN, shipTypeId: 1, systemId: 1 }],
      })),
    },
  });

describe('payoutPilots', () => {
  it('weights each pilot by minutes seen, longest first', () => {
    expect(payoutPilots(op([10, 74]))).toEqual([
      { characterId: 2, minutes: 74, weight: 74 },
      { characterId: 1, minutes: 10, weight: 10 },
    ]);
  });

  it('gives a pilot seen for under a minute a weight of 1', () => {
    expect(payoutPilots(op([0]))).toEqual([{ characterId: 1, minutes: 0, weight: 1 }]);
  });

  it('scales weights down together when the longest passes the weight limit', () => {
    expect(payoutPilots(op([2000, 1000])).map((p) => p.weight)).toEqual([1000, 500]);
  });
});
