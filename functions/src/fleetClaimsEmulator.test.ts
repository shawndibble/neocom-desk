import { afterAll, beforeEach, expect, it } from 'vitest';
import type { Caller } from './actorAuth.js';
import {
  addFleetClaim,
  decideFleetClaim,
  fileFleetClaim,
  type FleetClaimDeps,
} from './fleetClaimsStore.js';
import { parseAttendanceUpload, parsePublishInput } from './fleetOps.js';
import {
  closeFleetOp,
  listFleetOps,
  publishFleetOp,
  setFleetEntry,
  uploadFleetAttendance,
  type FleetViewer,
} from './fleetOpsStore.js';
import { clearEmulator, emulatorDb as db, emulatorSuite } from './testSupport/emulator.js';

const T0 = Date.parse('2026-12-13T12:00:00Z');
const OP = '0f8fad5b-d9cb-469f-a165-70867728950e';
const HASH = 'a'.repeat(40);

let now = T0;
let victim = 2;
const pushed: { token: string; data: Record<string, string> }[] = [];

const deps = (): FleetClaimDeps => ({
  db,
  now: () => now,
  affiliations: async (ids) =>
    new Map(ids.map((id) => [id, { corporationId: 1000001, allianceId: null }])),
  characterNames: async (ids) => new Map(ids.map((id) => [id, `Pilot ${id}`])),
  isOfficer: async () => false,
  killmails: {
    zkill: async () => ({ hash: HASH, totalValue: 100_000_000 }),
    killmail: async (killmailId) => ({
      killmailId,
      killedAt: T0,
      solarSystemId: 30000142,
      victim: { characterId: victim, corporationId: 1000001, shipTypeId: 587, items: [] },
    }),
    shipGroupId: async () => 25,
    jitaValue: async () => null,
  },
  push: {
    send: async (message) => {
      pushed.push(message);
      return 'sent';
    },
  },
});

const device = (id: string, characterId: number, events: string[]) =>
  db
    .collection('deviceRegistrations')
    .doc(id)
    .set({
      fcmToken: `fcm-${id}`,
      characterIds: [characterId],
      serverEventsByCharacter: { [String(characterId)]: events },
    });

const caller = (id: number): Caller => ({ uid: `char:${id}`, ownerHash: `h${id}` });
const viewer = (id: number): FleetViewer => ({ ...caller(id), characterId: id });

const terms = { name: 'Half', percentage: 50, maxIsk: null, windowDays: 7, overrides: [] };

const publish = async (reimbursement: unknown = terms) =>
  publishFleetOp(
    deps(),
    caller(1),
    parsePublishInput({
      opId: OP,
      create: true,
      base: null,
      header: {
        name: 'Open roam',
        type: 'combat',
        audience: { kind: 'link', id: null, name: '' },
        startsAt: T0,
        formUp: '',
        briefing: '',
        calendarEventId: null,
        fits: [],
        takesSignUps: true,
        hasWaitlist: false,
        pilotLimit: 256,
        bossId: 1,
        fleetId: null,
        startedAt: T0,
        endedAt: null,
        reimbursement,
      },
    })
  );

const signUp = (id: number) =>
  setFleetEntry(deps(), caller(id), {
    opId: OP,
    list: 'signup',
    entry: {
      role: 'dps',
      shipTypeId: 587,
      fitId: null,
      eft: null,
      skills: null,
      answer: 'coming',
    },
  });

const seen = (ids: number[], gaps: { from: number; to: number }[] = [], lastReadAt = T0) =>
  uploadFleetAttendance(
    deps(),
    caller(1),
    parseAttendanceUpload({
      opId: OP,
      fleetId: null,
      attendance: {
        pilots: ids.map((characterId) => ({
          characterId,
          spans: [{ from: T0, to: T0, shipTypeId: 587, systemId: 30000142 }],
        })),
        lastReadAt,
        gaps,
      },
    })
  );

const add = (id: number, killmailId = 77) =>
  addFleetClaim(deps(), caller(id), { opId: OP, ref: { killmailId } });

const file = (id: number, killmailId = 42) => {
  victim = id;
  return fileFleetClaim(deps(), caller(id), { opId: OP, ref: { killmailId } });
};

const approve = (id: number) =>
  decideFleetClaim(deps(), caller(id), {
    opId: OP,
    killmailId: 42,
    decision: { kind: 'approve', amountIsk: 50_000_000 },
  });

const claimsSeenBy = async (id: number) =>
  (await listFleetOps(deps(), [viewer(id)], new Map())).ops[0]?.claims;

emulatorSuite('Fleet Op loss claims', () => {
  beforeEach(async () => {
    now = T0;
    pushed.length = 0;
    await clearEmulator();
    await publish();
    await signUp(2);
    await signUp(3);
    await seen([2, 3]);
  });

  afterAll(clearEmulator);

  it('files a pilot’s own loss with the value looked up on the server', async () => {
    expect(await file(2)).toMatchObject({
      characterId: 2,
      name: 'Pilot 2',
      killmailId: 42,
      valueIsk: 100_000_000,
      classId: 25,
      state: 'pending',
    });
    await expect(file(2)).rejects.toMatchObject({ details: { reason: 'already-claimed' } });
  });

  it('pushes a pilot’s Loss Claim to the op’s creator, but not one the creator added', async () => {
    await device('creator', 1, ['claimFiled']);
    await file(2);
    expect(pushed).toHaveLength(1);
    expect(pushed[0].token).toBe('fcm-creator');
    expect(JSON.parse(pushed[0].data.fire)).toEqual({
      eventId: 'claimFiled',
      characterId: 1,
      kind: 'loss',
      killmailId: 42,
      pilotName: 'Pilot 2',
      filedAt: T0,
      opId: OP,
      opName: 'Open roam',
    });
    pushed.length = 0;
    victim = 9;
    await add(1);
    expect(pushed).toEqual([]);
  });

  it('refuses another pilot’s loss, a stranger and an op that pays nothing', async () => {
    victim = 3;
    await expect(
      fileFleetClaim(deps(), caller(2), { opId: OP, ref: { killmailId: 7 } })
    ).rejects.toMatchObject({ details: { reason: 'not-your-loss' } });
    await expect(file(9)).rejects.toMatchObject({ details: { reason: 'not-on-op' } });
    await publish(null);
    await expect(file(2)).rejects.toMatchObject({ details: { reason: 'no-reimbursement' } });
  });

  it('refuses a pilot who signed up but was never seen', async () => {
    await signUp(4);
    await expect(file(4)).rejects.toMatchObject({ details: { reason: 'not-on-op' } });
  });

  it('takes a signed-up pilot’s loss inside a tracking gap, but not a stranger’s', async () => {
    await signUp(4);
    await seen([2], [{ from: T0 - 1000, to: T0 + 1 }], T0 + 1);
    await expect(file(9)).rejects.toMatchObject({ details: { reason: 'not-on-op' } });
    expect(await file(4)).toMatchObject({ characterId: 4, state: 'pending' });
  });

  it('counts the time since tracking stopped as a gap', async () => {
    await signUp(4);
    now = T0 + 3_600_000;
    expect(await file(4)).toMatchObject({ characterId: 4, state: 'pending' });
  });

  it('refuses a claim past the window', async () => {
    now = T0 + 8 * 86_400_000;
    await expect(file(2)).rejects.toMatchObject({ details: { reason: 'outside-window' } });
  });

  it('lets only the creator add any pilot’s loss, once, whoever it was', async () => {
    victim = 9;
    await expect(add(2)).rejects.toMatchObject({ details: { reason: 'not-yours' } });
    now = T0 + 20 * 86_400_000;
    expect(await add(1)).toMatchObject({ characterId: 9, addedByCreator: true, state: 'pending' });
    await expect(add(1)).rejects.toMatchObject({ details: { reason: 'already-claimed' } });
  });

  it('shows the creator every claim and a pilot only their own', async () => {
    await file(2);
    await file(3, 43);
    expect((await claimsSeenBy(1))?.map((c) => c.characterId).sort()).toEqual([2, 3]);
    expect((await claimsSeenBy(2))?.map((c) => c.characterId)).toEqual([2]);
  });

  it('lets only the creator decide and pay', async () => {
    await file(2);
    await expect(approve(2)).rejects.toMatchObject({ details: { reason: 'not-yours' } });
    expect(await approve(1)).toMatchObject({ state: 'approved', amountIsk: 50_000_000 });
  });

  it('removes claims with the op', async () => {
    await file(2);
    await closeFleetOp(deps(), caller(1), { opId: OP, change: 'delete', at: T0 });
    expect((await db.collection(`fleetOps/${OP}/claims`).get()).size).toBe(0);
    expect((await db.collection(`fleetOps/${OP}/claimThrottle`).get()).size).toBe(0);
  });
});
