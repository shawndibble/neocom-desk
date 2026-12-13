import { afterAll, beforeEach, expect, it } from 'vitest';
import type { Caller } from './actorAuth.js';
import { decideFleetClaim, fileFleetClaim, type FleetClaimDeps } from './fleetClaimsStore.js';
import { parsePublishInput } from './fleetOps.js';
import {
  closeFleetOp,
  listFleetOps,
  publishFleetOp,
  setFleetEntry,
  type FleetViewer,
} from './fleetOpsStore.js';
import { clearEmulator, emulatorDb as db, emulatorSuite } from './testSupport/emulator.js';

const T0 = Date.parse('2026-12-13T12:00:00Z');
const OP = '0f8fad5b-d9cb-469f-a165-70867728950e';
const HASH = 'a'.repeat(40);

let now = T0;
let victim = 2;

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
});

const caller = (id: number): Caller => ({ uid: `char:${id}`, ownerHash: `h${id}` });
const viewer = (id: number): FleetViewer => ({ ...caller(id), characterId: id });

const terms = { name: 'Half', percentage: 50, maxIsk: null, windowDays: 7, overrides: [] };

const publish = (reimbursement: unknown = terms) =>
  publishFleetOp(
    deps(),
    caller(1),
    parsePublishInput({
      opId: OP,
      create: true,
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
        cancelledAt: null,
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
    await clearEmulator();
    await publish();
    await signUp(2);
    await signUp(3);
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

  it('refuses another pilot’s loss, a stranger and an op that pays nothing', async () => {
    victim = 3;
    await expect(
      fileFleetClaim(deps(), caller(2), { opId: OP, ref: { killmailId: 7 } })
    ).rejects.toMatchObject({ details: { reason: 'not-your-loss' } });
    await expect(file(9)).rejects.toMatchObject({ details: { reason: 'not-on-op' } });
    await publish(null);
    await expect(file(2)).rejects.toMatchObject({ details: { reason: 'no-reimbursement' } });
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
