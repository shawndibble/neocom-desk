import { isSyncConfigured } from '@/app/syncStatus';
import { getValidAccessToken } from '@/auth/session';
import { db } from '@/db';
import { opState } from '@/engine/fleets/ops';
import {
  ackPush,
  mergeRemote,
  planPush,
  type FleetCommand,
  type FleetOpRecord,
  type RemoteFleetOp,
} from '@/engine/fleets/sync';
import { MINUTE_MS } from '@/lib/age';
import { callableErrorReason } from '@/lib/callableError';
import { useActiveCharacter } from '@/stores/activeCharacter';
import { isOnline } from '@/stores/network';
import type { CallableAction } from '../../../functions/src/callableManifest';

const DELETES_KEY = 'fleetSync.deletes';
const MAX_TOKENS = 50;
const MAX_KNOWN_OPS = 500;
const LIVE_PULL_MS = MINUTE_MS - 5_000;
const SHARED_PULL_MS = 5 * MINUTE_MS;
const IDLE_PULL_MS = 30 * MINUTE_MS;

interface FleetListResult {
  ops: RemoteFleetOp[];
  deleted: string[];
}

interface PendingDelete {
  opId: string;
  characterId: number;
}

export const fleetSyncEnabled = (): boolean => isSyncConfigured() && isOnline();

let chain: Promise<void> = Promise.resolve();
let lastPull = 0;

function enqueue(task: () => Promise<void>): Promise<void> {
  chain = chain.then(task).catch(() => undefined);
  return chain;
}

async function call<Out>(characterId: number, name: CallableAction, data: unknown): Promise<Out> {
  const { callSignedIn } = await import('@/sync/signedInCallable');
  return callSignedIn<unknown, Out>(characterId, name, data);
}

function send(opId: string, command: FleetCommand): Promise<unknown> {
  const { as } = command;
  switch (command.kind) {
    case 'publish':
      return call(as, 'publishFleetOpCallable', {
        opId,
        create: command.create,
        header: command.header,
      });
    case 'close':
      return call(as, 'closeFleetOpCallable', { opId, change: command.change, at: command.at });
    case 'entry':
      return call(as, 'setFleetEntryCallable', { opId, list: command.list, entry: command.entry });
    case 'manage':
      return call(as, 'manageFleetEntryCallable', {
        opId,
        list: command.list,
        characterId: command.characterId,
        change: command.change,
      });
    case 'attendance':
      return call(as, 'uploadFleetAttendanceCallable', {
        opId,
        fleetId: command.fleetId,
        attendance: command.attendance,
      });
  }
}

async function myCharacterIds(): Promise<Set<number>> {
  return new Set((await db.characters.toArray()).map((c) => c.characterId));
}

async function pendingDeletes(): Promise<PendingDelete[]> {
  return ((await db.settings.get(DELETES_KEY))?.value as PendingDelete[] | undefined) ?? [];
}

function changeDeletes(change: (held: PendingDelete[]) => PendingDelete[]): Promise<void> {
  return db.transaction('rw', db.settings, async () => {
    await db.settings.put({ key: DELETES_KEY, value: change(await pendingDeletes()) });
  });
}

const isFinal = (error: unknown) => {
  const reason = callableErrorReason(error);
  return reason !== null && reason !== 'esi-error';
};

async function flushDeletes(): Promise<void> {
  for (const { opId, characterId } of await pendingDeletes()) {
    try {
      await send(opId, { kind: 'close', as: characterId, change: 'delete', at: 0 });
    } catch (error) {
      if (!isFinal(error)) continue;
    }
    await changeDeletes((held) => held.filter((entry) => entry.opId !== opId));
  }
}

async function acknowledge(opId: string, command: FleetCommand, refused: boolean) {
  await db.transaction('rw', db.fleetOps, async () => {
    const fresh = await db.fleetOps.get(opId);
    if (!fresh) return;
    const server = ackPush(fresh.server, command);
    await db.fleetOps.put({
      ...fresh,
      server: refused && server ? { ...server, updatedAt: 0 } : server,
    });
  });
}

async function pushAll(): Promise<void> {
  await flushDeletes();
  const mine = await myCharacterIds();
  for (const record of await db.fleetOps.toArray()) {
    for (const command of planPush(record, mine)) {
      let refused = false;
      try {
        await send(record.id, command);
      } catch (error) {
        const creating = command.kind === 'publish' && command.create;
        refused = !creating && isFinal(error);
        if (!refused) {
          if (command.kind === 'publish') break;
          continue;
        }
      }
      await acknowledge(record.id, command, refused);
    }
  }
}

async function dropDeleted(opId: string, mine: ReadonlySet<number>): Promise<void> {
  const local: FleetOpRecord | undefined = await db.fleetOps.get(opId);
  if (!local?.server || local.audience.kind === 'private') return;
  const recorded = mine.has(local.bossId) && local.attendance.pilots.length > 0;
  if (!local.payouts?.length && !recorded) return db.fleetOps.delete(opId);
  await db.fleetOps.put({
    ...local,
    audience: { kind: 'private', id: null, name: '' },
    server: undefined,
  });
}

async function pullAll(): Promise<void> {
  const mine = await myCharacterIds();
  const signedIn = (
    await Promise.allSettled(
      [...mine].map(async (characterId) => ({
        characterId,
        accessToken: await getValidAccessToken(characterId),
      }))
    )
  ).flatMap((result) => (result.status === 'fulfilled' ? [result.value] : []));
  const [signer] = signedIn;
  if (!signer) return;
  const have = Object.fromEntries(
    (await db.fleetOps.toArray())
      .flatMap((op) => (op.server ? [[op.id, op.server.updatedAt] as const] : []))
      .slice(0, MAX_KNOWN_OPS)
  );
  const result = await call<FleetListResult>(signer.characterId, 'listFleetOpsCallable', {
    accessTokens: signedIn.slice(0, MAX_TOKENS).map((entry) => entry.accessToken),
    have,
  });
  await db.transaction('rw', db.fleetOps, db.settings, async () => {
    const skip = new Set((await pendingDeletes()).map((entry) => entry.opId));
    for (const view of result.ops) {
      if (skip.has(view.id)) continue;
      await db.fleetOps.put(mergeRemote(await db.fleetOps.get(view.id), view, mine));
    }
    for (const opId of result.deleted) await dropDeleted(opId, mine);
  });
}

export function pushFleets(): Promise<void> {
  return fleetSyncEnabled() ? enqueue(pushAll) : Promise.resolve();
}

export function pullFleets(minAgeMs: number): Promise<void> {
  if (!fleetSyncEnabled() || Date.now() - lastPull < minAgeMs) return Promise.resolve();
  lastPull = Date.now();
  return enqueue(async () => {
    await pushAll();
    await pullAll();
  });
}

export async function refreshFleets(): Promise<void> {
  if (!fleetSyncEnabled()) return;
  const shared = (await db.fleetOps.toArray()).filter((op) => op.audience.kind !== 'private');
  if (shared.some((op) => opState(op) === 'live')) return pullFleets(LIVE_PULL_MS);
  return pullFleets(shared.length > 0 ? SHARED_PULL_MS : IDLE_PULL_MS);
}

export async function noteFleetDelete(record: FleetOpRecord | undefined): Promise<void> {
  if (!record || record.audience.kind === 'private') return;
  if (!(await myCharacterIds()).has(record.characterId)) return;
  await changeDeletes((held) => [
    ...held.filter((entry) => entry.opId !== record.id),
    { opId: record.id, characterId: record.characterId },
  ]);
}

export async function fetchLinkOp(opId: string): Promise<void> {
  const mine = await myCharacterIds();
  const local = await db.fleetOps.get(opId);
  if (local && mine.has(local.characterId)) return;
  const active = useActiveCharacter.getState().activeCharacterId;
  const signer = active !== null && mine.has(active) ? active : [...mine][0];
  let view: RemoteFleetOp;
  if (signer === undefined) {
    const { callRouted } = await import('@/sync/routedCallable');
    view = await callRouted<unknown, RemoteFleetOp>('readLinkFleetOpCallable', { opId }, undefined);
  } else {
    view = await call<RemoteFleetOp>(signer, 'readLinkFleetOpCallable', { opId });
  }
  await db.transaction('rw', db.fleetOps, async () => {
    const held = await db.fleetOps.get(opId);
    await db.fleetOps.put(
      mergeRemote(held, view, mine, new Set(signer === undefined ? [] : [signer]))
    );
  });
}
