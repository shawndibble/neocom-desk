import { afterAll, beforeEach, expect, it } from 'vitest';
import type { Caller } from './actorAuth.js';
import { ALERTS_FLEET_SCOPE, ALERTS_SCOPE, type AlertGrantDoc } from './alertGrant.js';
import { firestoreAlertGrantStore } from './alertGrantStore.js';
import { parsePublishInput, type SharedAttendance } from './fleetOps.js';
import { publishFleetOp, type FleetDeps } from './fleetOpsStore.js';
import { runFleetTracking, FLEET_TRACK_MAX_MS, type FleetReadOutcome } from './fleetTracking.js';
import {
  firestoreFleetTracking,
  getFleetTracking,
  startFleetTracking,
  stopFleetTracking,
} from './fleetTrackingStore.js';
import { HOUR_MS, MINUTE_MS } from './timeConstants.js';
import { clearEmulator, emulatorDb as db, emulatorSuite } from './testSupport/emulator.js';

const T0 = Date.parse('2026-12-17T12:00:00Z');
const OP = '0f8fad5b-d9cb-469f-a165-70867728950e';
const BOSS = 7;
let now = T0;

const caller = (id: number): Caller => ({ uid: `char:${id}`, ownerHash: `h${id}` });

const fleetDeps = (): FleetDeps => ({
  db,
  now: () => now,
  affiliations: async (ids) =>
    new Map(ids.map((id) => [id, { corporationId: 1, allianceId: null }])),
  characterNames: async (ids) => new Map(ids.map((id) => [id, `Pilot ${id}`])),
  isOfficer: async () => false,
});

const grants = firestoreAlertGrantStore(db);
const grantDoc = (scopes: string[]): AlertGrantDoc => ({
  encryptedRefreshToken: 'x',
  clientId: 'c',
  enabledAt: 1,
  highWaterId: null,
  etag: null,
  seenTypes: [],
  status: 'active',
  scopes,
});

const publish = () =>
  publishFleetOp(fleetDeps(), caller(BOSS), {
    opId: OP,
    create: true,
    base: null,
    header: parsePublishInput({
      opId: OP,
      create: true,
      header: {
        name: 'Roam',
        type: 'combat',
        audience: { kind: 'link', id: null, name: '' },
        startsAt: T0,
        formUp: '',
        briefing: '',
        calendarEventId: null,
        fits: [],
        takesSignUps: true,
        hasWaitlist: true,
        pilotLimit: 15,
        bossId: BOSS,
        fleetId: null,
        startedAt: null,
        endedAt: null,
      },
    }).header,
  });

const members = (ids: number[]): FleetReadOutcome => ({
  kind: 'members',
  fleetId: 55,
  members: ids.map((characterId) => ({
    characterId,
    shipTypeId: 621,
    systemId: 30000142,
    joinedAt: T0 - HOUR_MS,
  })),
});

let outcome: FleetReadOutcome = members([BOSS, 8]);
let released: number[] = [];
const runDeps = () =>
  firestoreFleetTracking({
    db,
    now: () => now,
    grants,
    refresh: async () => ({ kind: 'ok', accessToken: 'tok' }),
    readFleet: async () => outcome,
    release: async (id) => void released.push(id),
    log: () => undefined,
  });
const start = () => startFleetTracking({ db, now: () => now, grants }, caller(BOSS), { opId: OP });
const op = async () => (await db.doc(`fleetOps/${OP}`).get()).data()!;
const tracking = async () => (await db.doc(`fleetTracking/${OP}`).get()).data();

emulatorSuite('fleet tracking store', () => {
  beforeEach(async () => {
    await clearEmulator();
    now = T0;
    outcome = members([BOSS, 8]);
    released = [];
    await publish();
    await grants.set(BOSS, grantDoc([ALERTS_FLEET_SCOPE]));
  });
  afterAll(clearEmulator);

  it('starts only for the op boss with the fleet permission, and reports the 12 hour end', async () => {
    const { until } = await start();
    expect(until).toBe(T0 + FLEET_TRACK_MAX_MS);
    expect(await getFleetTracking(db, caller(BOSS), { opId: OP })).toEqual({ until });
    expect(await getFleetTracking(db, caller(9), { opId: OP })).toEqual({ until: null });
    await grants.set(BOSS, grantDoc([ALERTS_SCOPE]));
    await expect(start()).rejects.toThrow('fleet reading');
    await expect(
      startFleetTracking({ db, now: () => now, grants }, caller(9), { opId: OP })
    ).rejects.toThrow();
  });

  it('reads every minute, building attendance on the op, then stops itself at 12 hours', async () => {
    await start();
    now += MINUTE_MS;
    await runFleetTracking(runDeps());
    now += MINUTE_MS;
    await runFleetTracking(runDeps());
    const attendance = (await db.doc(`fleetOps/${OP}/attendance/record`).get()).data() as
      SharedAttendance | undefined;
    expect(attendance?.pilots.map((p) => p.characterId).sort()).toEqual([BOSS, 8]);
    expect(attendance?.pilots[0]!.spans).toHaveLength(1);
    expect((await op()).rosterIds.sort()).toEqual([BOSS, 8]);
    now = T0 + FLEET_TRACK_MAX_MS + MINUTE_MS;
    await runFleetTracking(runDeps());
    expect(await tracking()).toBeUndefined();
    expect(released).toEqual([BOSS]);
  });

  it('ends the op at the last reading once the fleet is gone for three reads', async () => {
    await start();
    now += MINUTE_MS;
    await runFleetTracking(runDeps());
    outcome = { kind: 'fleet-gone' };
    for (let i = 0; i < 3; i += 1) {
      now += MINUTE_MS;
      await runFleetTracking(runDeps());
    }
    expect((await op()).endedAt).toBe(T0 + MINUTE_MS);
    expect(await tracking()).toBeUndefined();
  });

  it('stops tracking when the boss stops it, keeping the attendance, and drops a fleet-only grant', async () => {
    await start();
    now += MINUTE_MS;
    await runFleetTracking(runDeps());
    await stopFleetTracking(db, caller(BOSS), { opId: OP }, async (id) => void released.push(id));
    expect(await tracking()).toBeUndefined();
    expect(released).toEqual([BOSS]);
    expect((await op()).lastReadAt).toBe(T0 + MINUTE_MS);
    await expect(stopFleetTracking(db, caller(9), { opId: OP })).resolves.toBeUndefined();
  });
});
