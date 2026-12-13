import { describe, expect, it } from 'vitest';
import { EMPTY_ATTENDANCE } from './attendance';
import { localLinkWindow, markPaid, payoutPilots, walletShares } from './payout';
import { opFixture } from './testOps';
import type { FleetOpPayout } from './types';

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

const payout = (id: string, createdAt: number, ids: number[]): FleetOpPayout => ({
  id,
  name: id,
  communityId: null,
  createdAt,
  totalIsk: 100,
  shares: ids.map((characterId) => ({
    characterId,
    pilotName: `Pilot ${characterId}`,
    isk: 50,
    paid: false,
  })),
});

describe('walletShares', () => {
  it('keys each share by its pilot so wallet entries can be matched', () => {
    expect(walletShares(payout('a', 1, [7]))).toEqual([
      { id: '7', characterId: 7, isk: 50, paid: false },
    ]);
  });
});

describe('localLinkWindow', () => {
  const first = payout('a', 100, [1]);
  const later = payout('b', 500, [1]);

  it('runs from the payout until the next one the same creator made, on any op', () => {
    const ops = [
      opFixture({ id: 'one', characterId: 5, payouts: [first] }),
      opFixture({ id: 'two', characterId: 5, payouts: [later] }),
    ];
    expect(localLinkWindow(ops, ops[0]!, first)).toEqual({ from: 100, until: 500 });
  });

  it('stays open past payouts that are not its creator’s own local ones', () => {
    const ops = [
      opFixture({ id: 'one', characterId: 5, payouts: [first] }),
      opFixture({ id: 'two', characterId: 6, payouts: [later] }),
      opFixture({
        id: 'three',
        characterId: 5,
        payouts: [{ ...later, id: 'c', communityId: 'x' }],
      }),
    ];
    expect(localLinkWindow(ops, ops[0]!, first)).toEqual({ from: 100, until: Infinity });
  });
});

describe('markPaid', () => {
  const payouts = [payout('a', 1, [1, 2]), payout('b', 2, [1])];
  const paid = (list: FleetOpPayout[]) => list.map((p) => p.shares.map((s) => s.paid));

  it('marks only the named pilots of one payout', () => {
    expect(paid(markPaid(payouts, 'a', [2], true))).toEqual([[false, true], [false]]);
  });

  it('marks every pilot when none are named', () => {
    expect(paid(markPaid(payouts, 'a', null, true))).toEqual([[true, true], [false]]);
  });
});
