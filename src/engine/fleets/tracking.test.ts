import { describe, expect, it } from 'vitest';
import { EMPTY_ATTENDANCE } from './attendance';
import { opFixture, signUpFixture } from './testOps';
import { FLEET_GONE_READS, outcomeChange } from './tracking';
import type { FleetOp } from './types';

const live = (patch: Partial<FleetOp> = {}) =>
  opFixture({
    startedAt: 0,
    trackStatus: 'tracking',
    fleetId: 7,
    attendance: { ...EMPTY_ATTENDANCE, lastReadAt: 100 },
    waiting: [signUpFixture(3)],
    ...patch,
  });

const gone = (op: FleetOp): FleetOp => ({
  ...op,
  ...outcomeChange(op, { kind: 'fleet-gone' }, 500),
});

describe('outcomeChange', () => {
  it('pauses on the first fleet-gone reads instead of ending the op', () => {
    const op = gone(gone(live()));
    expect(op).toMatchObject({ endedAt: null, trackStatus: 'fleet-gone', goneReads: 2 });
  });

  it('ends at the last good read after enough in a row, keeping the waitlist', () => {
    let op = live();
    for (let i = 0; i < FLEET_GONE_READS; i++) op = gone(op);
    expect(op).toMatchObject({ endedAt: 100, trackStatus: 'off' });
    expect(op.waiting).toHaveLength(1);
  });

  it('counts only consecutive fleet-gone reads', () => {
    const twice = gone(gone(live()));
    const op = { ...twice, ...outcomeChange(twice, { kind: 'unreachable' }, 500) };
    expect(gone(gone(op)).endedAt).toBeNull();
  });

  it('records a member read and clears the count', () => {
    const op = gone(live());
    const change = outcomeChange(op, { kind: 'members', fleetId: 7, members: [] }, 500);
    expect(change).toMatchObject({ trackStatus: 'tracking', goneReads: 0, fleetId: 7 });
  });

  it('reads a missing fleet before any was tracked as not boss', () => {
    expect(gone(live({ fleetId: null })).trackStatus).toBe('not-boss');
  });

  it('changes nothing on an op that is not live', () => {
    expect(outcomeChange(live({ endedAt: 5 }), { kind: 'fleet-gone' }, 500)).toEqual({});
  });
});
