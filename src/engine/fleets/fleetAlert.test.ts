import { describe, expect, it } from 'vitest';
import { MINUTE_MS } from '../../lib/age';
import { diffFleetOpStarting, fleetAlertEntries } from './fleetAlert';
import { opFixture, signUpFixture } from './testOps';

const startsAt = 100 * MINUTE_MS;

describe('fleet op starting alert', () => {
  const mine = opFixture({
    id: 'mine',
    name: 'Home defence',
    startsAt,
    signUps: [signUpFixture(1)],
  });

  it('lists only planned ops the pilot signed up to or runs', () => {
    const ops = [
      mine,
      opFixture({ id: 'other', startsAt, characterId: 2, bossId: 2 }),
      opFixture({ id: 'run', startsAt, characterId: 1 }),
      opFixture({ id: 'off', startsAt, characterId: 1, cancelledAt: 1 }),
      opFixture({ id: 'live', startsAt, characterId: 1, startedAt: 1 }),
    ];
    expect(fleetAlertEntries(ops, 1).map((entry) => entry.opId)).toEqual(['mine', 'run']);
  });

  it('fires once, half an hour before the start', () => {
    const entries = fleetAlertEntries([mine], 1);
    const at = (nowMs: number) => ({ entries, nowMs });
    const early = at(60 * MINUTE_MS);
    const due = at(71 * MINUTE_MS);
    expect(diffFleetOpStarting(1, at(0), early)).toEqual([]);
    expect(diffFleetOpStarting(1, early, due)).toEqual([
      { eventId: 'fleetOpStarting', characterId: 1, opId: 'mine', title: 'Home defence', startsAt },
    ]);
    expect(diffFleetOpStarting(1, due, at(80 * MINUTE_MS))).toEqual([]);
    expect(diffFleetOpStarting(1, undefined, due)).toEqual([]);
  });

  it('says nothing about an op that already started', () => {
    const entries = fleetAlertEntries([mine], 1);
    expect(diffFleetOpStarting(1, { entries, nowMs: 0 }, { entries, nowMs: startsAt + 1 })).toEqual(
      []
    );
  });
});
