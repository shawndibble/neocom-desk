import { useCallback, useEffect } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '@/db';
import { applyReading, EMPTY_ATTENDANCE, expiredOpIds } from '@/engine/fleets/attendance';
import { opState } from '@/engine/fleets/ops';
import { FLEET_CAP, type FleetOp, type FleetSignUp, type FleetWaiter } from '@/engine/fleets/types';
import { useKeyedLoad } from '@/lib/useAsyncLoad';
import {
  fetchLinkOp,
  fleetSyncEnabled,
  noteFleetDelete,
  pullFleets,
  pushFleets,
} from './fleetSync';
import type { FleetOutcome } from './readFleet';

const PAGE_PULL_MS = 30_000;

export type FleetOpDraft = Pick<
  FleetOp,
  | 'name'
  | 'type'
  | 'audience'
  | 'startsAt'
  | 'formUp'
  | 'briefing'
  | 'calendarEventId'
  | 'fits'
  | 'takesSignUps'
  | 'hasWaitlist'
  | 'pilotLimit'
>;

export interface FleetPerson {
  characterId: number;
  name: string;
}

export function newFleetOp(draft: FleetOpDraft, creator: FleetPerson): FleetOp {
  return {
    ...draft,
    id: crypto.randomUUID(),
    characterId: creator.characterId,
    creatorName: creator.name,
    bossId: creator.characterId,
    bossName: creator.name,
    fleetId: null,
    startedAt: null,
    endedAt: null,
    cancelledAt: null,
    trackStatus: 'off',
    attendance: EMPTY_ATTENDANCE,
    signUps: [],
    waiting: [],
  };
}

export function privateDraft(name: string, now: number): FleetOpDraft {
  return {
    name,
    type: 'other',
    audience: { kind: 'private', id: null, name: '' },
    startsAt: now,
    formUp: '',
    briefing: '',
    calendarEventId: null,
    fits: [],
    takesSignUps: false,
    hasWaitlist: false,
    pilotLimit: FLEET_CAP,
  };
}

export async function createOp(draft: FleetOpDraft, creator: FleetPerson): Promise<string> {
  const op = newFleetOp(draft, creator);
  await db.fleetOps.add(op);
  void pushFleets();
  return op.id;
}

export async function changeOp(
  id: string,
  change: (op: FleetOp) => Partial<FleetOp>
): Promise<void> {
  await db.transaction('rw', db.fleetOps, async () => {
    const op = await db.fleetOps.get(id);
    if (op) await db.fleetOps.put({ ...op, ...change(op) });
  });
  void pushFleets();
}

export async function deleteOp(id: string): Promise<void> {
  await noteFleetDelete(await db.fleetOps.get(id));
  await db.fleetOps.delete(id);
  void pushFleets();
}

export function startTracking(id: string, now: number): Promise<void> {
  return changeOp(id, (op) => ({
    startedAt: op.startedAt ?? now,
    endedAt: null,
    trackStatus: 'tracking',
  }));
}

export function endOp(id: string, now: number): Promise<void> {
  return changeOp(id, () => ({ endedAt: now, trackStatus: 'off', waiting: [] }));
}

export function cancelOp(id: string, now: number): Promise<void> {
  return changeOp(id, () => ({ cancelledAt: now, trackStatus: 'off' }));
}

export function recordOutcome(id: string, outcome: FleetOutcome, now: number): Promise<void> {
  return changeOp(id, (op) => {
    if (opState(op) !== 'live') return {};
    switch (outcome.kind) {
      case 'members':
        return {
          fleetId: outcome.fleetId,
          trackStatus: 'tracking',
          attendance: applyReading(op.attendance, outcome.members, now, op.startedAt!),
        };
      case 'fleet-gone':
        return op.fleetId === null
          ? { trackStatus: 'not-boss' }
          : { endedAt: op.attendance.lastReadAt ?? now, trackStatus: 'off', waiting: [] };
      default:
        return { trackStatus: outcome.kind };
    }
  });
}

const without = <T extends { characterId: number }>(rows: readonly T[], characterId: number) =>
  rows.filter((row) => row.characterId !== characterId);

export function signUp(id: string, entry: FleetSignUp): Promise<void> {
  return changeOp(id, (op) => ({
    signUps: [...without(op.signUps, entry.characterId), entry],
  }));
}

export function removeSignUp(id: string, characterId: number): Promise<void> {
  return changeOp(id, (op) => ({ signUps: without(op.signUps, characterId) }));
}

export function joinWaitlist(id: string, entry: FleetWaiter): Promise<void> {
  return changeOp(id, (op) => ({ waiting: [...without(op.waiting, entry.characterId), entry] }));
}

export function leaveWaitlist(id: string, characterId: number): Promise<void> {
  return changeOp(id, (op) => ({ waiting: without(op.waiting, characterId) }));
}

export async function pruneOldOps(now: number): Promise<void> {
  await db.fleetOps.bulkDelete(expiredOpIds(await db.fleetOps.toArray(), now));
}

export function useFleetOps(): FleetOp[] | undefined {
  useEffect(() => {
    void pullFleets(PAGE_PULL_MS);
  }, []);
  return useLiveQuery(async () =>
    (await db.fleetOps.toArray()).sort((a, b) => a.startsAt - b.startsAt)
  );
}

export function useFleetOp(id: string | undefined): FleetOp | null | undefined {
  const op = useLiveQuery(async () => (id ? ((await db.fleetOps.get(id)) ?? null) : null), [id]);
  const elsewhere = op === null || (op?.server !== undefined && op.audience.kind === 'link');
  const fetchOp = useCallback(() => fetchLinkOp(id!), [id]);
  const fetched = useKeyedLoad(
    id !== undefined && elsewhere && fleetSyncEnabled() ? id : null,
    fetchOp
  );
  return op === null && fetched.status === 'loading' ? undefined : op;
}

export function setPilotRecord(
  pilotId: number,
  change: Partial<{ note: string; quietArchived: boolean }>
): Promise<void> {
  return db.transaction('rw', db.fleetPilots, async () => {
    const row = (await db.fleetPilots.get(pilotId)) ?? { pilotId, note: '', quietArchived: false };
    await db.fleetPilots.put({ ...row, ...change });
  });
}

export function useFleetPilots() {
  return useLiveQuery(
    async () => new Map((await db.fleetPilots.toArray()).map((row) => [row.pilotId, row]))
  );
}
