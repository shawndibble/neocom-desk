import { afterAll, beforeEach, expect, it } from 'vitest';
import type { Caller } from './actorAuth.js';
import { sweepFleetOps, deleteFleetOpsOfAudience } from './fleetOpsDocs.js';
import { parsePublishInput, type SharedAttendance, type SharedShip } from './fleetOps.js';
import {
  closeFleetOp,
  listFleetOps,
  manageFleetEntry,
  publishFleetOp,
  purgeOwnFleetOps,
  readLinkFleetOp,
  setFleetEntry,
  uploadFleetAttendance,
  type FleetDeps,
  type FleetViewer,
} from './fleetOpsStore.js';
import { DAY_MS } from './timeConstants.js';
import { clearEmulator, emulatorDb as db, emulatorSuite } from './testSupport/emulator.js';

const T0 = Date.parse('2026-12-13T12:00:00Z');
const OP = '0f8fad5b-d9cb-469f-a165-70867728950e';
const CORP = 98000001;

let now = T0;
const corps = new Map<number, number>([
  [1, CORP],
  [2, CORP],
  [3, 98000002],
  [4, CORP],
]);
const officers = new Set<number>([4]);

const deps = (): FleetDeps => ({
  db,
  now: () => now,
  affiliations: async (ids) =>
    new Map(ids.map((id) => [id, { corporationId: corps.get(id) ?? 1000001, allianceId: null }])),
  characterNames: async (ids) => new Map(ids.map((id) => [id, `Pilot ${id}`])),
  isOfficer: async (viewer) => officers.has(viewer.characterId),
});

const caller = (id: number): Caller => ({ uid: `char:${id}`, ownerHash: `h${id}` });
const viewer = (id: number): FleetViewer => ({ ...caller(id), characterId: id });

const header = (over: Record<string, unknown> = {}) =>
  parsePublishInput({
    opId: OP,
    create: true,
    header: {
      name: 'Home defence',
      type: 'combat',
      audience: { kind: 'corp', id: String(CORP), name: 'Corp' },
      startsAt: T0,
      formUp: '',
      briefing: 'secret',
      calendarEventId: null,
      fits: [],
      takesSignUps: true,
      hasWaitlist: true,
      pilotLimit: 256,
      bossId: 1,
      fleetId: null,
      startedAt: null,
      endedAt: null,
      ...over,
    },
  }).header;

const stored = async () => (await db.doc(`fleetOps/${OP}`).get()).data()!;

const publish = async (
  by = 1,
  over: Record<string, unknown> = {},
  create = true,
  base?: number | null
) =>
  publishFleetOp(deps(), caller(by), {
    opId: OP,
    create,
    base: base === undefined ? (create ? null : (await stored()).headerStamp) : base,
    header: header(over),
  });

const ship: SharedShip = {
  role: 'dps',
  shipTypeId: 587,
  fitId: null,
  eft: null,
  skills: { missing: [], canFlyFitIds: [] },
  answer: 'coming',
};

const signUp = (id: number) =>
  setFleetEntry(deps(), caller(id), { opId: OP, list: 'signup', entry: ship });

const reading = (ids: number[], at: number): SharedAttendance => ({
  pilots: ids.map((characterId) => ({
    characterId,
    spans: [{ from: T0, to: at, shipTypeId: 587, systemId: 30000142 }],
  })),
  lastReadAt: at,
  gaps: [],
});

const upload = (by: number, ids: number[], at = now) =>
  uploadFleetAttendance(deps(), caller(by), { opId: OP, fleetId: 7, attendance: reading(ids, at) });

const list = async (id: number, have = new Map<string, number>()) =>
  listFleetOps(deps(), [viewer(id)], have);

emulatorSuite('fleet ops store', () => {
  beforeEach(async () => {
    await clearEmulator();
    now = T0;
  });
  afterAll(clearEmulator);

  it('lets only the creator write the header, and only from inside the audience', async () => {
    await expect(publish(3)).rejects.toThrow('audience');
    await publish();
    await expect(publish(2)).rejects.toThrow('not yours');
    await expect(
      publish(1, { audience: { kind: 'link', id: null, name: '' } }, false)
    ).rejects.toThrow('keeps its audience');
  });

  it('lists an op to its audience and hides it from everyone else', async () => {
    await publish();
    await signUp(2);
    const member = await list(2);
    expect(member.ops.map((o) => o.id)).toEqual([OP]);
    expect(member.ops[0].attendanceFull).toBe(false);
    expect((await list(3)).ops).toEqual([]);
    expect((await list(4)).ops[0].attendanceFull).toBe(true);
    const updatedAt = member.ops[0].updatedAt;
    expect((await list(2, new Map([[OP, updatedAt]]))).unchanged).toEqual([OP]);
  });

  it('signs up only the caller, and lets only a manager change another entry', async () => {
    await publish();
    await expect(signUp(3)).rejects.toThrow('not found');
    await signUp(2);
    const own = (await list(1)).ops[0].signUps;
    expect(own.map((s) => [s.characterId, s.name])).toEqual([[2, 'Pilot 2']]);
    await expect(
      manageFleetEntry(deps(), caller(4), {
        opId: OP,
        list: 'signup',
        characterId: 2,
        change: { kind: 'remove' },
      })
    ).rejects.toThrow('not yours');
    await manageFleetEntry(deps(), caller(1), {
      opId: OP,
      list: 'signup',
      characterId: 2,
      change: { kind: 'remove' },
    });
    expect((await list(1)).ops[0].signUps).toEqual([]);
  });

  it('takes attendance from the boss only and shows the live roster to pilots in it', async () => {
    await publish(1, { startedAt: T0 });
    await expect(upload(2, [2])).rejects.toThrow('not yours');
    now = T0 + 60_000;
    await upload(1, [1, 3]);
    const guest = (await list(3)).ops[0];
    expect(guest.attendance!.pilots.map((p) => p.characterId)).toEqual([1, 3]);
    expect(guest.signUps).toEqual([]);
    const member = (await list(2)).ops[0];
    expect(member.attendance!.pilots).toEqual([]);
    await expect(upload(1, [1], T0 + 30_000)).resolves.toEqual({ stored: false });
  });

  it('shows a link visitor the op and their own entry, nothing else', async () => {
    await publish(1, { audience: { kind: 'link', id: null, name: '' } });
    await signUp(2);
    await signUp(3);
    const anonymous = await readLinkFleetOp(deps(), null, OP);
    expect(anonymous.signUps).toEqual([]);
    const visitor = await readLinkFleetOp(deps(), caller(3), OP);
    expect(visitor.signUps.map((s) => s.characterId)).toEqual([3]);
    expect(visitor.attendance).toBeNull();
  });

  it('never answers a public read for a corp op', async () => {
    await publish();
    await expect(readLinkFleetOp(deps(), caller(3), OP)).rejects.toThrow('not found');
  });

  it('deletes a closed op and its attendance 30 days after the end', async () => {
    await publish(1, { startedAt: T0 });
    await upload(1, [1, 3]);
    await closeFleetOp(deps(), caller(1), { opId: OP, change: 'end', at: T0 });
    await sweepFleetOps(db, T0 + 29 * DAY_MS);
    expect((await db.doc(`fleetOps/${OP}/attendance/record`).get()).exists).toBe(true);
    await sweepFleetOps(db, T0 + 30 * DAY_MS);
    expect((await db.doc(`fleetOps/${OP}/attendance/record`).get()).exists).toBe(false);
    expect((await db.doc(`fleetOps/${OP}`).get()).exists).toBe(false);
  });

  it('ends a started op nobody has read for a day, then deletes it like any other', async () => {
    await publish(1, { startedAt: T0 });
    now = T0 + 60_000;
    await upload(1, [1, 3]);
    await sweepFleetOps(db, now + DAY_MS);
    expect((await stored()).endedAt).toBeNull();
    await sweepFleetOps(db, now + DAY_MS + 1);
    const ended = await stored();
    expect(ended).toMatchObject({ endedAt: T0 + 60_000, rosterIds: [] });
    expect(ended.headerStamp).toBe(ended.updatedAt);
    await sweepFleetOps(db, T0 + 31 * DAY_MS);
    expect((await db.doc(`fleetOps/${OP}`).get()).exists).toBe(false);
  });

  it('takes no sign-up for an op left unread, before the sweep reaches it', async () => {
    await publish(1, { startedAt: T0 });
    now = T0 + DAY_MS + 1;
    await expect(signUp(2)).rejects.toThrow('over');
  });

  it('never lets a close time delete the op early', async () => {
    await publish(1, { startedAt: T0, bossId: 2 });
    now = T0 + 3_600_000;
    await closeFleetOp(deps(), caller(2), { opId: OP, change: 'end', at: 0 });
    expect(await stored()).toMatchObject({ endedAt: T0, sweepAt: T0 + 30 * DAY_MS });
  });

  it('forgets the fleet when an op is reopened', async () => {
    await publish(1, { startedAt: T0 });
    await upload(1, [1]);
    await closeFleetOp(deps(), caller(1), { opId: OP, change: 'end', at: T0 });
    now = T0 + 3 * DAY_MS;
    await closeFleetOp(deps(), caller(1), { opId: OP, change: 'reopen', at: 0 });
    expect(await stored()).toMatchObject({
      fleetId: null,
      endedAt: null,
      sweepAt: now + DAY_MS,
    });
  });

  it('refuses a publish made over a header it never saw', async () => {
    const first = await publish();
    expect(first.headerStamp).toBe((await stored()).headerStamp);
    const second = await publish(1, { briefing: 'new' }, false, first.headerStamp);
    await expect(publish(1, {}, false, first.headerStamp)).rejects.toMatchObject({
      details: { reason: 'stale' },
    });
    await expect(publish(1, {}, false, second.headerStamp)).resolves.toBeDefined();
  });

  it('accepts the largest attendance a fleet can upload', async () => {
    await publish(1, { startedAt: T0 });
    const spans = Array.from({ length: 48 }, (_, i) => ({
      from: T0 + i,
      to: T0 + i,
      shipTypeId: 587,
      systemId: 30000142,
    }));
    const pilots = Array.from({ length: 250 }, (_, i) => ({
      characterId: 90_000_000 + i,
      spans,
    }));
    await uploadFleetAttendance(deps(), caller(1), {
      opId: OP,
      fleetId: null,
      attendance: {
        pilots,
        lastReadAt: T0,
        gaps: Array.from({ length: 500 }, () => ({ from: T0, to: T0 })),
      },
    });
    expect((await db.doc(`fleetOps/${OP}/attendance/record`).get()).exists).toBe(true);
  });

  it('starts an op from the first reading of a boss on another device', async () => {
    await publish(1, { bossId: 2 });
    now = T0 + 60_000;
    await upload(2, [2]);
    expect((await db.doc(`fleetOps/${OP}`).get()).get('startedAt')).toBe(T0);
    await publish(1, { bossId: 2 }, false);
    expect((await db.doc(`fleetOps/${OP}`).get()).get('startedAt')).toBe(T0);
  });

  it('refuses a sold creator Character the old owner’s ops', async () => {
    await publish(1, { audience: { kind: 'link', id: null, name: '' }, startedAt: T0 });
    const sold: Caller = { uid: 'char:1', ownerHash: 'new' };
    await expect(
      uploadFleetAttendance(deps(), sold, {
        opId: OP,
        fleetId: null,
        attendance: reading([1], T0),
      })
    ).rejects.toThrow('not yours');
  });

  it('leaves a tombstone on delete, so other devices drop their copy', async () => {
    await publish();
    await signUp(2);
    await closeFleetOp(deps(), caller(1), { opId: OP, change: 'delete', at: T0 });
    expect((await list(2)).deleted).toEqual([OP]);
    expect((await db.doc(`fleetOps/${OP}`).get()).get('briefing')).toBe('');
    expect((await db.collection(`fleetOps/${OP}/signups`).get()).size).toBe(0);
    await expect(publish(1, {}, false, 1)).rejects.toThrow('deleted');
  });

  it('lets only the creator share a deleted op again', async () => {
    await publish();
    await closeFleetOp(deps(), caller(1), { opId: OP, change: 'delete', at: T0 });
    await expect(publish(2)).rejects.toThrow('not yours');
    await publish(1, {}, true);
    expect((await list(2)).ops.map((o) => o.id)).toEqual([OP]);
    expect((await stored()).deletedAt).toBeNull();
  });

  it('removes only the current owner’s link and alliance ops on delete-all', async () => {
    await publish();
    expect(await purgeOwnFleetOps(db, 'char:1', now, 'h1')).toBe(0);
    await deleteFleetOpsOfAudience(db, `corp:${CORP}`);
    expect((await db.doc(`fleetOps/${OP}`).get()).exists).toBe(false);
    await publish(1, { audience: { kind: 'link', id: null, name: '' } });
    expect(await purgeOwnFleetOps(db, 'char:1', now, 'sold')).toBe(0);
    expect(await purgeOwnFleetOps(db, 'char:1', now, 'h1')).toBe(1);
    expect((await list(1)).deleted).toEqual([OP]);
  });
});
