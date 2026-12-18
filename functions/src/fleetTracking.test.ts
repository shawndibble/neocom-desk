import { describe, expect, it } from 'vitest';
import type { Attendance } from './fleetModel.js';
import {
  FLEET_TRACK_MAX_MS,
  runFleetTracking,
  type FleetReadOutcome,
  type FleetTrackingDeps,
  type TrackedOp,
  type TrackingRecord,
} from './fleetTracking.js';

const MIN = 60_000;
const NOW = 10_000 * MIN;

const record = (over: Partial<TrackingRecord> = {}): TrackingRecord => ({
  opId: 'op1',
  characterId: 7,
  startedAt: NOW - 5 * MIN,
  expiresAt: NOW - 5 * MIN + FLEET_TRACK_MAX_MS,
  goneReads: 0,
  ...over,
});

const liveOp = (over: Partial<TrackedOp> = {}): TrackedOp => ({
  bossId: 7,
  startedAt: NOW - 30 * MIN,
  endedAt: null,
  fleetId: null,
  deleted: false,
  ...over,
});

function harness(
  over: {
    records?: TrackingRecord[];
    op?: TrackedOp | null;
    token?: Awaited<ReturnType<FleetTrackingDeps['accessToken']>>;
    outcome?: FleetReadOutcome;
    attendance?: Attendance | null;
  } = {}
) {
  const stopped: [string, string][] = [];
  const stored: { opId: string; fleetId: number; attendance: Attendance }[] = [];
  const ended: [string, number][] = [];
  const patches: [string, number][] = [];
  const deps: FleetTrackingDeps = {
    now: () => NOW,
    list: async () => over.records ?? [record()],
    readOp: async () => (over.op === undefined ? liveOp() : over.op),
    accessToken: async () => over.token ?? { kind: 'ok', accessToken: 'tok' },
    readFleet: async () =>
      over.outcome ?? {
        kind: 'members',
        fleetId: 55,
        members: [{ characterId: 7, shipTypeId: 1, systemId: 2, joinedAt: NOW - 20 * MIN }],
      },
    readAttendance: async () => over.attendance ?? null,
    store: async (opId, fleetId, attendance) => void stored.push({ opId, fleetId, attendance }),
    endOp: async (opId, at) => void ended.push([opId, at]),
    setGoneReads: async (opId, n) => void patches.push([opId, n]),
    stop: async (opId, reason) => void stopped.push([opId, reason]),
    log: () => undefined,
  };
  return { deps, stopped, stored, ended, patches };
}

describe('runFleetTracking', () => {
  it('asks for one access token per Character in a run', async () => {
    const h = harness({
      records: [record(), record({ opId: 'op2' })],
    });
    let asked = 0;
    h.deps.accessToken = async () => {
      asked += 1;
      return { kind: 'ok', accessToken: 'tok' };
    };
    await runFleetTracking(h.deps);
    expect(asked).toBe(1);
  });

  it('stops working through the list once the minute budget is spent', async () => {
    const h = harness({ records: [record(), record({ opId: 'op2' })] });
    let clock = NOW;
    h.deps.now = () => (clock += 40_000);
    const summary = await runFleetTracking(h.deps);
    expect(summary.read).toBe(1);
  });

  it('does nothing when nothing is tracked', async () => {
    const h = harness({ records: [] });
    expect(await runFleetTracking(h.deps)).toEqual({ read: 0, stopped: 0 });
  });

  it('reads the fleet and stores the merged attendance', async () => {
    const h = harness();
    await runFleetTracking(h.deps);
    expect(h.stored).toHaveLength(1);
    expect(h.stored[0]).toMatchObject({ opId: 'op1', fleetId: 55 });
    expect(h.stored[0]!.attendance.lastReadAt).toBe(NOW);
    expect(h.stored[0]!.attendance.pilots[0]!.characterId).toBe(7);
  });

  it('continues from the attendance already on the server', async () => {
    const before: Attendance = {
      pilots: [
        {
          characterId: 7,
          spans: [{ from: NOW - 2 * MIN, to: NOW - MIN, shipTypeId: 1, systemId: 2 }],
        },
      ],
      lastReadAt: NOW - MIN,
      gaps: [],
    };
    const h = harness({ attendance: before });
    await runFleetTracking(h.deps);
    expect(h.stored[0]!.attendance.pilots[0]!.spans).toEqual([
      { from: NOW - 2 * MIN, to: NOW, shipTypeId: 1, systemId: 2 },
    ]);
  });

  it.each([
    ['past 12 hours', { expiresAt: NOW }, undefined, 'expired'],
    ['the op was deleted or gone', {}, null, 'op-ended'],
    ['the op ended', {}, liveOp({ endedAt: NOW - MIN }), 'op-ended'],
    ['the op has a different boss', {}, liveOp({ bossId: 8 }), 'boss-changed'],
  ] as const)('stops tracking when %s', async (_n, rec, op, reason) => {
    const h = harness({ records: [record(rec)], ...(op === undefined ? {} : { op }) });
    await runFleetTracking(h.deps);
    expect(h.stopped).toEqual([['op1', reason]]);
    expect(h.stored).toHaveLength(0);
  });

  it('stops when the grant is gone, and skips the tick when SSO is only unreachable', async () => {
    const lost = harness({ token: { kind: 'lost' } });
    await runFleetTracking(lost.deps);
    expect(lost.stopped).toEqual([['op1', 'grant-lost']]);
    const retry = harness({ token: { kind: 'retry' } });
    await runFleetTracking(retry.deps);
    expect(retry.stopped).toEqual([]);
    expect(retry.stored).toEqual([]);
  });

  it('stops when the Character is no longer the boss or ESI refuses access', async () => {
    for (const kind of ['not-boss', 'no-access'] as const) {
      const h = harness({ outcome: { kind } });
      await runFleetTracking(h.deps);
      expect(h.stopped).toEqual([['op1', kind]]);
    }
  });

  it('keeps going when ESI is unreachable', async () => {
    const h = harness({ outcome: { kind: 'unreachable' } });
    await runFleetTracking(h.deps);
    expect(h.stopped).toEqual([]);
    expect(h.stored).toEqual([]);
  });

  it('counts missing-fleet reads and ends the op on the third, at the last reading', async () => {
    const first = harness({ outcome: { kind: 'fleet-gone' }, op: liveOp({ fleetId: 55 }) });
    await runFleetTracking(first.deps);
    expect(first.patches).toEqual([['op1', 1]]);
    expect(first.ended).toEqual([]);
    const third = harness({
      records: [record({ goneReads: 2 })],
      outcome: { kind: 'fleet-gone' },
      op: liveOp({ fleetId: 55 }),
      attendance: { pilots: [], lastReadAt: NOW - 3 * MIN, gaps: [] },
    });
    await runFleetTracking(third.deps);
    expect(third.ended).toEqual([['op1', NOW - 3 * MIN]]);
    expect(third.stopped).toEqual([['op1', 'fleet-gone']]);
  });

  it('a missing fleet before any reading is not an ended op', async () => {
    const h = harness({ outcome: { kind: 'fleet-gone' }, op: liveOp({ fleetId: null }) });
    await runFleetTracking(h.deps);
    expect(h.stopped).toEqual([['op1', 'not-boss']]);
  });

  it('one failing op does not stop the others', async () => {
    const h = harness({ records: [record({ opId: 'bad' }), record({ opId: 'good' })] });
    const read = h.deps.readOp;
    h.deps.readOp = async (id) => {
      if (id === 'bad') throw new Error('boom');
      return read(id);
    };
    const summary = await runFleetTracking(h.deps);
    expect(h.stored.map((s) => s.opId)).toEqual(['good']);
    expect(summary.read).toBe(1);
  });
});
