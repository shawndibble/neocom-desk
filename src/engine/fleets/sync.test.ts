import { describe, expect, it } from 'vitest';
import {
  ackPush,
  headerOf,
  mergeRemote,
  planPush,
  type FleetOpRecord,
  type FleetServerBase,
  type RemoteFleetOp,
} from './sync';
import type { LossClaim } from './reimbursement';
import { opFixture, signUpFixture } from './testOps';

const corp = { kind: 'corp' as const, id: '98000001', name: 'Corp' };
const mine = new Set([1]);

const shared = (patch: Partial<FleetOpRecord> = {}): FleetOpRecord =>
  opFixture({ audience: corp, ...patch });

const baseOf = (op: FleetOpRecord): FleetServerBase => ({
  updatedAt: 5,
  headerStamp: 4,
  header: headerOf(op),
  signUps: op.signUps,
  waiting: op.waiting,
  lastReadAt: op.attendance.lastReadAt,
});

const synced = (patch: Partial<FleetOpRecord> = {}): FleetOpRecord => {
  const op = shared(patch);
  return { ...op, server: baseOf(op) };
};

const remoteOf = (op: FleetOpRecord, patch: Partial<RemoteFleetOp> = {}): RemoteFleetOp => ({
  ...headerOf(op),
  id: op.id,
  creatorId: op.characterId,
  creatorName: op.creatorName,
  bossName: op.bossName,
  updatedAt: 9,
  headerStamp: 8,
  signUps: op.signUps,
  waiting: op.waiting,
  attendance: op.attendance,
  attendanceFull: true,
  ...patch,
});

const span = (from: number, to: number) => ({ from, to, shipTypeId: 587, systemId: 30000142 });

describe('planPush', () => {
  it('sends nothing for a private op that was never shared', () => {
    expect(planPush(opFixture(), mine)).toEqual([]);
  });

  it('deletes the server copy of an op made private again', () => {
    const op = synced();
    expect(planPush({ ...op, audience: opFixture().audience }, mine)).toEqual([
      expect.objectContaining({ kind: 'close', change: 'delete', as: 1 }),
    ]);
  });

  it('publishes a new op, then the entries of this device only', () => {
    const op = shared({ signUps: [signUpFixture(1), signUpFixture(2)] });
    expect(planPush(op, mine).map((c) => c.kind)).toEqual(['publish', 'entry']);
    expect(planPush(op, mine)[0]).toMatchObject({ create: true });
  });

  it('never publishes an op someone else made', () => {
    expect(planPush(shared({ characterId: 7, bossId: 7 }), mine)).toEqual([]);
  });

  it('has nothing to send once server and device agree', () => {
    expect(planPush(synced({ signUps: [signUpFixture(1)] }), mine)).toEqual([]);
  });

  it('withdraws an own entry and manages another pilot’s as the creator', () => {
    const op = synced({ signUps: [signUpFixture(1), signUpFixture(2), signUpFixture(3)] });
    const next = { ...op, signUps: [signUpFixture(2, { role: 'scout' })] };
    expect(planPush(next, mine)).toEqual([
      expect.objectContaining({ kind: 'entry', characterId: 1, entry: null }),
      expect.objectContaining({
        kind: 'manage',
        characterId: 2,
        change: { kind: 'role', role: 'scout' },
      }),
      expect.objectContaining({ kind: 'manage', characterId: 3, change: { kind: 'remove' } }),
    ]);
  });

  it('leaves another pilot’s entry alone on a member’s device', () => {
    const op = synced({ characterId: 7, bossId: 7, signUps: [signUpFixture(2)] });
    expect(planPush({ ...op, signUps: [] }, mine)).toEqual([]);
  });

  it('uploads attendance read since the last upload', () => {
    const op = synced({ startedAt: 0 });
    const next = { ...op, attendance: { pilots: [], lastReadAt: 60, gaps: [] } };
    expect(planPush(next, mine)).toEqual([expect.objectContaining({ kind: 'attendance', as: 1 })]);
    const done = planPush(next, mine).reduce(ackPush, next.server);
    expect(planPush({ ...next, server: done }, mine)).toEqual([]);
  });
});

describe('reopening', () => {
  it('lets a boss who did not make the op reopen it', () => {
    const op = synced({ characterId: 7, startedAt: 0, endedAt: 5 });
    expect(planPush({ ...op, endedAt: null }, mine)).toEqual([
      { kind: 'close', as: op.bossId, change: 'reopen', at: 0 },
    ]);
    const acked = ackPush(op.server, { kind: 'close', as: op.bossId, change: 'reopen', at: 0 });
    expect(acked?.header.endedAt).toBeNull();
  });
});

describe('mergeRemote', () => {
  it('creates a mirrored op that this device does not track', () => {
    const op = mergeRemote(undefined, remoteOf(shared({ characterId: 7, startedAt: 0 })), mine);
    expect(op).toMatchObject({ characterId: 7, trackStatus: 'off', server: { updatedAt: 9 } });
    expect(planPush(op, mine)).toEqual([]);
  });

  it('keeps an unsent local change and takes every other field from the server', () => {
    const op = synced({ signUps: [] });
    const local = { ...op, briefing: 'mine', signUps: [signUpFixture(1)] };
    const merged = mergeRemote(local, remoteOf(op, { formUp: 'Jita' }), mine);
    expect(merged.briefing).toBe('mine');
    expect(merged.formUp).toBe('Jita');
    expect(merged.signUps.map((s) => s.characterId)).toEqual([1]);
    expect(planPush(merged, mine).map((c) => c.kind)).toEqual(['publish', 'entry']);
  });

  it('keeps local-only data: payouts, tracking state and a longer attendance', () => {
    const local = synced({
      startedAt: 0,
      trackStatus: 'tracking',
      fleetId: 5,
      attendance: { pilots: [{ characterId: 1, spans: [span(0, 90)] }], lastReadAt: 90, gaps: [] },
      payouts: [
        { id: 'p', name: 'Loot', communityId: null, createdAt: 1, totalIsk: 1, shares: [] },
      ],
    });
    const merged = mergeRemote(
      local,
      remoteOf(local, { attendance: null, fleetId: null, attendanceFull: false }),
      mine
    );
    expect(merged.payouts).toHaveLength(1);
    expect(merged.trackStatus).toBe('tracking');
    expect(merged.fleetId).toBe(5);
    expect(merged.attendance.lastReadAt).toBe(90);
  });

  it('adds a partial roster to what it already holds instead of replacing it', () => {
    const local = synced({
      characterId: 7,
      bossId: 7,
      startedAt: 0,
      attendance: {
        pilots: [{ characterId: 1, spans: [span(0, 10), span(20, 30)] }],
        lastReadAt: 30,
        gaps: [],
      },
    });
    const merged = mergeRemote(
      local,
      remoteOf(local, {
        attendanceFull: false,
        attendance: {
          pilots: [{ characterId: 2, spans: [span(0, 40)] }],
          lastReadAt: 40,
          gaps: [],
        },
      }),
      mine
    );
    expect(merged.attendance.pilots.map((p) => p.characterId)).toEqual([1, 2]);
    expect(merged.attendance.pilots[0].spans).toHaveLength(2);
    expect(merged.attendance.lastReadAt).toBe(40);
  });

  it('keeps the tracking gaps a partial read brings', () => {
    const local = synced({ characterId: 7, bossId: 7, startedAt: 0 });
    const gaps = [{ from: 10, to: 20 }];
    const merged = mergeRemote(
      local,
      remoteOf(local, {
        attendanceFull: false,
        attendance: { pilots: [], lastReadAt: 40, gaps },
      }),
      mine
    );
    expect(merged.attendance.gaps).toEqual(gaps);
  });

  const terms = { name: 'Half', percentage: 50, maxIsk: null, windowDays: 7, overrides: [] };
  const claim = (killmailId: number, patch: Partial<LossClaim> = {}): LossClaim => ({
    characterId: 2,
    name: 'Pilot 2',
    killmailId,
    killmailHash: 'a'.repeat(40),
    killedAt: 1,
    shipTypeId: 587,
    classId: 25,
    valueIsk: 1,
    filedAt: 2,
    state: 'pending',
    amountIsk: null,
    reason: null,
    decidedAt: null,
    paidAt: null,
    ...patch,
  });

  it('takes the server’s state of a claim and keeps one it never sent', () => {
    const local = synced({ claims: [claim(1), claim(2)] });
    const paid = claim(1, { state: 'paid' });
    const merged = mergeRemote(local, remoteOf(local, { claims: [paid, claim(3)] }), mine);
    expect(merged.claims?.map((c) => [c.killmailId, c.state])).toEqual([
      [1, 'paid'],
      [2, 'pending'],
      [3, 'pending'],
    ]);
  });

  it('keeps claims when the server sends none', () => {
    const local = synced({ claims: [claim(1)] });
    expect(mergeRemote(local, remoteOf(local), mine).claims).toHaveLength(1);
  });

  it('does not republish an op just because the server spells no terms as null', () => {
    const op = shared();
    const merged = mergeRemote(synced(), remoteOf(op, { reimbursement: null }), mine);
    expect(planPush(merged, mine)).toEqual([]);
  });

  it('publishes the terms copied onto an op', () => {
    const op = { ...synced(), reimbursement: terms };
    expect(planPush(op, mine)).toEqual([
      expect.objectContaining({
        kind: 'publish',
        header: expect.objectContaining({ reimbursement: terms }),
      }),
    ]);
  });

  it('drops an entry the server no longer has', () => {
    const local = synced({ signUps: [signUpFixture(2)] });
    expect(mergeRemote(local, remoteOf(local, { signUps: [] }), mine).signUps).toEqual([]);
  });

  it('merges only the named pilots’ entries from a public read', () => {
    const local = synced({ signUps: [signUpFixture(1), signUpFixture(2)] });
    const merged = mergeRemote(local, remoteOf(local, { signUps: [] }), mine, new Set([1]));
    expect(merged.signUps.map((s) => s.characterId)).toEqual([2]);
  });
});

describe('publishing over a newer server copy', () => {
  it('names the header version it edited, and takes the new one from the answer', () => {
    const op = { ...synced(), briefing: 'mine' };
    const [command] = planPush(op, mine);
    expect(command).toMatchObject({ kind: 'publish', create: false, base: 4 });
    expect(ackPush(op.server, command!, 11)?.headerStamp).toBe(11);
  });

  it('keeps only its own edit when it merges the newer copy', () => {
    const op = { ...synced({ startedAt: 1 }), briefing: 'mine' };
    const merged = mergeRemote(op, remoteOf(synced({ startedAt: 1 }), { endedAt: 5 }), mine);
    expect(merged).toMatchObject({ briefing: 'mine', endedAt: 5 });
    expect(planPush(merged, mine)[0]).toMatchObject({ base: 8 });
  });

  it('does not repeat a first publish the server called invalid until it changes', () => {
    const op = shared();
    const refusal = {
      of: 'publish' as const,
      reason: 'invalid-argument',
      header: headerOf(op),
      lastReadAt: null,
    };
    expect(planPush({ ...op, refusal }, mine)).toEqual([]);
    expect(planPush({ ...op, refusal, name: 'Shorter' }, mine)).toHaveLength(1);
  });
});

describe('a reopen on another device', () => {
  it('keeps the later reopen time, so the op is not read as left unread', () => {
    const local = synced({ reopenedAt: 10 });
    expect(mergeRemote(local, remoteOf(local, { reopenedAt: 20 }), mine).reopenedAt).toBe(20);
    expect(mergeRemote(local, remoteOf(local), mine).reopenedAt).toBe(10);
    expect(mergeRemote(undefined, remoteOf(local, { reopenedAt: 20 }), mine).reopenedAt).toBe(20);
  });
});

describe('a guest view', () => {
  const guestView = (op: FleetOpRecord) =>
    remoteOf(op, {
      guest: true,
      bossId: op.characterId,
      bossName: op.creatorName,
      fleetId: null,
      calendarEventId: null,
      attendance: null,
      attendanceFull: false,
    });

  it('keeps the boss, fleet and calendar event this device already knows', () => {
    const op = synced({
      audience: { kind: 'link', id: null, name: '' },
      characterId: 7,
      bossId: 1,
      bossName: 'Me',
      fleetId: 5,
      calendarEventId: 3,
      startedAt: 0,
      trackStatus: 'tracking',
      signUps: [signUpFixture(1), signUpFixture(2)],
    });
    const merged = mergeRemote(op, { ...guestView(op), signUps: [] }, mine, new Set([1]));
    expect(merged).toMatchObject({ bossId: 1, bossName: 'Me', fleetId: 5, calendarEventId: 3 });
    expect(merged.server?.header.bossId).toBe(1);
    expect(merged.server?.signUps.map((s) => s.characterId)).toEqual([2]);
    expect(merged.server?.updatedAt).toBe(5);
  });

  it('asks for the full op again when it is all this device has', () => {
    const op = shared({ characterId: 7, bossId: 1 });
    const created = mergeRemote(undefined, guestView(op), mine);
    expect(created.server?.updatedAt).toBe(0);
    expect(mergeRemote(created, remoteOf(op), mine).bossId).toBe(1);
  });
});

describe('an op shared again after this device dropped its server copy', () => {
  it('takes the server header rather than making it private again', () => {
    const op = shared();
    const dropped = { ...op, audience: opFixture().audience };
    const merged = mergeRemote(dropped, remoteOf(op), mine);
    expect(merged.audience).toEqual(corp);
    expect(planPush(merged, mine)).toEqual([]);
  });
});
