import { describe, expect, it } from 'vitest';
import { claimOp, claimOpFlag, lossOp, pilotOps, trackedLoss } from './lossOp';
import { opFixture, signUpFixture } from './testOps';

const span = { from: 1_000_000, to: 2_000_000, shipTypeId: 587, systemId: 30000142 };
const tracked = opFixture({
  id: 'tracked',
  startsAt: 1_000_000,
  attendance: {
    pilots: [{ characterId: 1, spans: [span] }],
    lastReadAt: 2_000_000,
    gaps: [],
  },
});

describe('loss to op', () => {
  it('finds the op the pilot was in when the ship was lost', () => {
    expect(lossOp([tracked], 1, 1_500_000)).toEqual({ op: tracked, span });
    expect(lossOp([tracked], 1, 2_100_000)?.op.id).toBe('tracked');
    expect(lossOp([tracked], 1, 3_000_000)).toBeNull();
    expect(lossOp([tracked], 2, 1_500_000)).toBeNull();
  });

  it('judges a loss against tracked corp ops only, from the first of them on', () => {
    const corp = {
      ...tracked,
      startedAt: 1_000_000,
      audience: { kind: 'corp' as const, id: '9', name: 'Corp' },
    };
    expect(trackedLoss([opFixture()], 1, 1_500_000)).toBeNull();
    expect(trackedLoss([{ ...tracked, startedAt: 1_000_000 }], 2, 1_500_000)).toBeNull();
    expect(trackedLoss([corp], 1, 1_500_000)).toEqual({ op: corp, span });
    expect(trackedLoss([corp], 2, 1_500_000)).toBe('untracked');
    expect(trackedLoss([corp], 2, 999_999)).toBeNull();
  });

  it('offers the ops a pilot signed up to or flew in, newest first', () => {
    const signed = opFixture({ id: 'signed', startsAt: 1_500_000, signUps: [signUpFixture(1)] });
    const later = opFixture({ id: 'later', startsAt: 9_000_000, signUps: [signUpFixture(1)] });
    const ops = [tracked, signed, later, opFixture({ id: 'other' })];
    expect(pilotOps(ops, 1, 0, 2_000_000).map((op) => op.id)).toEqual(['signed', 'tracked']);
    expect(pilotOps(ops, 1, 1_200_000, 2_000_000).map((op) => op.id)).toEqual(['signed']);
  });
});

describe('op shown on a claim', () => {
  const picked = { id: 'theirs', name: 'Their roam' };
  const match = { op: tracked, span };

  it('takes the op the pilot picked over what this device tracked', () => {
    expect(claimOp(picked, 'untracked')).toEqual({ ...picked, span: null });
    expect(claimOp(picked, match)).toEqual({ ...picked, span: null });
    expect(claimOp({ id: 'tracked', name: 'Fixture' }, match)).toEqual({
      id: 'tracked',
      name: 'Fixture',
      span,
    });
  });

  it('falls back to the tracked match, and flags only a claim with neither', () => {
    expect(claimOp(undefined, match)).toEqual({ id: 'tracked', name: tracked.name, span });
    expect(claimOp(undefined, 'untracked')).toBe('untracked');
    expect(claimOp(undefined, null)).toBeNull();
  });
});

describe('claim that does not match its op', () => {
  const mine = new Set([tracked.characterId]);
  const claim = {
    characterId: 1,
    killedAt: 1_500_000,
    hullTypeId: 587,
    fleetOp: { id: 'tracked' },
  };

  it('passes a pilot seen in that hull at loss time', () => {
    expect(claimOpFlag([tracked], claim, mine)).toBeNull();
  });

  it('flags a picked op that did not see the pilot then', () => {
    expect(claimOpFlag([tracked], { ...claim, characterId: 2 }, mine)).toBe('not-seen');
    expect(claimOpFlag([tracked], { ...claim, killedAt: 9_000_000 }, mine)).toBe('not-seen');
  });

  it('flags another hull, on a picked op or a matched one', () => {
    expect(claimOpFlag([tracked], { ...claim, hullTypeId: 1 }, mine)).toBe('other-hull');
    expect(claimOpFlag([tracked], { ...claim, hullTypeId: 1, fleetOp: undefined }, mine)).toBe(
      'other-hull'
    );
  });

  it('says nothing about attendance that may be only part of the fleet', () => {
    const theirs = { ...claim, characterId: 2 };
    expect(claimOpFlag([tracked], theirs, new Set([50]))).toBeNull();
    const corp = { ...tracked, audience: { kind: 'corp' as const, id: '9', name: 'Corp' } };
    expect(claimOpFlag([corp], theirs, new Set([50]))).toBe('not-seen');
  });

  it('says nothing it cannot know', () => {
    expect(claimOpFlag([], claim, mine)).toBeNull();
    expect(claimOpFlag([opFixture({ id: 'tracked' })], claim, mine)).toBeNull();
    const gap = { from: 4_000_000, to: 9_000_000 };
    const gapped = {
      ...tracked,
      startedAt: 1_000_000,
      endedAt: 9_000_000,
      attendance: { ...tracked.attendance, gaps: [gap] },
    };
    expect(claimOpFlag([gapped], { ...claim, killedAt: 5_000_000 }, mine)).toBeNull();
    expect(claimOpFlag([gapped], { ...claim, killedAt: 4_000_000 }, mine)).toBeNull();
  });

  it('counts the untracked tail of an op as a gap', () => {
    const tail = { ...tracked, startedAt: 1_000_000, endedAt: 9_000_000 };
    expect(claimOpFlag([tail], { ...claim, killedAt: 5_000_000 }, mine)).toBeNull();
  });
});
