import { beforeEach, describe, expect, it, vi } from 'vitest';
import { db } from '@/db';
import { headerOf, type FleetOpRecord, type RemoteFleetOp } from '@/engine/fleets/sync';
import { opFixture } from '@/engine/fleets/testOps';
import { seedCharacter } from '@/test/seed';

const callSignedIn = vi.fn();

vi.mock('@/app/syncStatus', () => ({ isSyncConfigured: () => true }));
vi.mock('@/auth/session', () => ({ getValidAccessToken: async () => 'token' }));
vi.mock('@/sync/signedInCallable', () => ({
  callSignedIn: (...args: unknown[]) => callSignedIn(...args),
}));

import { noteFleetDelete, pushFleets } from './fleetSync';

const audience = { kind: 'corp' as const, id: '98000001', name: 'Corp' };

const failure = (code: string, reason?: string) =>
  Object.assign(new Error(code), {
    code: `functions/${code}`,
    ...(reason ? { details: { reason } } : {}),
  });

const calls = (name: string) => callSignedIn.mock.calls.filter((call) => call[1] === name);

const stored = async () => (await db.fleetOps.get('op-1'))!;

const synced = (patch: Partial<FleetOpRecord> = {}): FleetOpRecord => {
  const op = opFixture({ audience, ...patch });
  return {
    ...op,
    server: {
      updatedAt: 5,
      headerStamp: 4,
      header: headerOf({ ...op, name: 'Op' }),
      signUps: [],
      waiting: [],
      lastReadAt: null,
    },
  };
};

beforeEach(async () => {
  callSignedIn.mockReset();
  await db.fleetOps.clear();
  await db.settings.clear();
  await seedCharacter(1);
});

describe('a refused first publish', () => {
  it('is recorded on the op and not repeated until the op changes', async () => {
    callSignedIn.mockRejectedValue(failure('invalid-argument'));
    await db.fleetOps.put(opFixture({ audience }));
    await pushFleets();
    expect((await stored()).refusal).toMatchObject({ of: 'publish', reason: 'invalid-argument' });
    await pushFleets();
    expect(calls('publishFleetOpCallable')).toHaveLength(1);

    callSignedIn.mockResolvedValue({ updatedAt: 9, headerStamp: 9 });
    await db.fleetOps.update('op-1', { name: 'Shorter' });
    await pushFleets();
    expect((await stored()).refusal).toBeUndefined();
    expect((await stored()).server?.headerStamp).toBe(9);
  });

  it('records the server’s reason and tries again', async () => {
    callSignedIn.mockRejectedValue(failure('resource-exhausted', 'too-many-ops'));
    await db.fleetOps.put(opFixture({ audience }));
    await pushFleets();
    await pushFleets();
    expect((await stored()).refusal).toMatchObject({ of: 'publish', reason: 'too-many-ops' });
    expect(calls('publishFleetOpCallable')).toHaveLength(2);
  });
});

describe('a refused attendance upload', () => {
  it('is final for that reading, even after a pull', async () => {
    callSignedIn.mockRejectedValue(failure('invalid-argument'));
    const attendance = { pilots: [], lastReadAt: 1000, gaps: [] };
    await db.fleetOps.put(synced({ startedAt: 1, attendance }));
    await pushFleets();
    expect((await stored()).refusal).toMatchObject({ of: 'attendance', lastReadAt: 1000 });
    const op = await stored();
    await db.fleetOps.put({ ...op, server: { ...op.server!, lastReadAt: null } });
    await pushFleets();
    expect(calls('uploadFleetAttendanceCallable')).toHaveLength(1);
  });
});

describe('publishing over a newer copy', () => {
  it('pulls, merges and publishes again on top of it', async () => {
    const remote: RemoteFleetOp = {
      ...headerOf(opFixture({ audience, briefing: 'from the other device' })),
      id: 'op-1',
      creatorId: 1,
      creatorName: 'Creator',
      bossName: 'Creator',
      updatedAt: 9,
      headerStamp: 8,
      signUps: [],
      waiting: [],
      attendance: null,
      attendanceFull: true,
    };
    callSignedIn.mockImplementation(async (_id, name, data: { base?: number }) => {
      if (name === 'listFleetOpsCallable') return { ops: [remote], deleted: [] };
      if (data.base !== 8) throw failure('failed-precondition', 'stale');
      return { updatedAt: 10, headerStamp: 10 };
    });
    await db.fleetOps.put(synced({ name: 'Renamed here' }));
    await pushFleets();
    expect(calls('publishFleetOpCallable').at(-1)?.[2]).toMatchObject({
      base: 8,
      header: { name: 'Renamed here', briefing: 'from the other device' },
    });
    expect(await stored()).toMatchObject({
      name: 'Renamed here',
      briefing: 'from the other device',
      server: { headerStamp: 10 },
    });
    expect((await stored()).refusal).toBeUndefined();
  });
});

describe('deleting an op', () => {
  const queued = async () => (await db.settings.get('fleetSync.deletes'))?.value;

  it('is sent for an op that was ever shared, even after it went private', async () => {
    await noteFleetDelete(synced({ audience: opFixture().audience }));
    expect(await queued()).toEqual([{ opId: 'op-1', characterId: 1 }]);
  });

  it('is not sent for an op that never left the device', async () => {
    await noteFleetDelete(opFixture());
    expect(await queued()).toBeUndefined();
  });
});
