import { describe, expect, it } from 'vitest';
import { EMPTY_ATTENDANCE } from './attendance';
import { opInvolves, opState, opSummary, overLimit, waitlistOf, signUpQueue } from './ops';
import { opFixture, signUpFixture } from './testOps';

const MIN = 60_000;

describe('opState', () => {
  it('reads cancelled, done, live, then planned', () => {
    expect(opState(opFixture())).toBe('planned');
    expect(opState(opFixture({ startedAt: 1 }))).toBe('live');
    expect(opState(opFixture({ startedAt: 1, endedAt: 2 }))).toBe('done');
    expect(opState(opFixture({ cancelledAt: 3 }))).toBe('cancelled');
  });
});

describe('pilot limit', () => {
  const signUps = [
    signUpFixture(1, { at: 3 }),
    signUpFixture(2, { at: 1 }),
    signUpFixture(3, { at: 2 }),
    signUpFixture(4, { at: 0, answer: 'maybe' }),
  ];

  it('sends the latest coming sign-ups past the limit to the waitlist', () => {
    expect(overLimit(signUps, 2).map((s) => s.characterId)).toEqual([1]);
    expect(overLimit(signUps, 256)).toEqual([]);
  });

  it('lists waiting pilots oldest first, leaving out anyone already in fleet', () => {
    const op = opFixture({
      pilotLimit: 2,
      signUps,
      waiting: [signUpFixture(9, { at: 0 }), signUpFixture(8, { at: 5 })],
      attendance: {
        ...EMPTY_ATTENDANCE,
        lastReadAt: 10,
        pilots: [{ characterId: 8, spans: [{ from: 0, to: 10, shipTypeId: 1, systemId: 1 }] }],
      },
    });
    expect(waitlistOf(op).map((w) => w.characterId)).toEqual([9, 1]);
  });
});

describe('signUpQueue', () => {
  const signUps = [signUpFixture(1, { at: 3 }), signUpFixture(2), signUpFixture(3, { at: 1 })];

  it('counts a pilot over the limit as waiting, not also as signed up', () => {
    const op = opFixture({ signUps, pilotLimit: 2 });
    expect(signUpQueue(op)).toMatchObject({ signedUp: 2, waiting: 1, overIds: new Set([1]) });
  });

  it('puts nobody on a waitlist that is off', () => {
    const op = opFixture({ signUps, pilotLimit: 2, hasWaitlist: false });
    expect(signUpQueue(op)).toMatchObject({ signedUp: 3, waiting: 0, overIds: new Set([1]) });
    expect(waitlistOf(op)).toEqual([]);
  });
});

describe('opSummary', () => {
  it('counts who turned out, walk-ins, no shows and length', () => {
    const span = { from: 0, to: 5 * MIN, shipTypeId: 1, systemId: 1 };
    const summary = opSummary(
      opFixture({
        startedAt: 0,
        endedAt: 74 * MIN,
        signUps: [signUpFixture(1), signUpFixture(2)],
        attendance: {
          ...EMPTY_ATTENDANCE,
          pilots: [
            { characterId: 1, spans: [span] },
            { characterId: 3, spans: [span] },
          ],
        },
      })
    );
    expect(summary).toEqual({
      pilots: 2,
      signedUp: 2,
      turnedOut: 1,
      walkIns: [3],
      lengthMs: 74 * MIN,
    });
  });
});

describe('opInvolves', () => {
  it('counts the creator, the boss, sign-ups, the waitlist and pilots seen', () => {
    const op = opFixture({
      characterId: 1,
      bossId: 2,
      signUps: [signUpFixture(3)],
      waiting: [signUpFixture(4)],
      attendance: { ...EMPTY_ATTENDANCE, pilots: [{ characterId: 5, spans: [] }] },
    });
    for (const id of [1, 2, 3, 4, 5]) expect(opInvolves(op, new Set([id]))).toBe(true);
    expect(opInvolves(op, new Set([6]))).toBe(false);
  });
});
