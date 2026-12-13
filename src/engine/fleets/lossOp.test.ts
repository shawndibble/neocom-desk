import { describe, expect, it } from 'vitest';
import { attendedBy, claimOp, lossOp, pilotOps } from './lossOp';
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

  it('counts an op as tracked only once attendance was read', () => {
    expect(attendedBy([opFixture()])).toBe(false);
    expect(attendedBy([tracked])).toBe(true);
  });

  it('offers the ops a pilot signed up to or flew in, newest first', () => {
    const signed = opFixture({ id: 'signed', startsAt: 1_500_000, signUps: [signUpFixture(1)] });
    const later = opFixture({ id: 'later', startsAt: 9_000_000, signUps: [signUpFixture(1)] });
    const cancelled = opFixture({ id: 'x', cancelledAt: 1, signUps: [signUpFixture(1)] });
    const ops = [tracked, signed, later, cancelled, opFixture({ id: 'other' })];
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
