import type { Firestore } from 'firebase-admin/firestore';
import type { Caller } from './actorAuth.js';
import { grantCoversFleet, type AlertGrantStore } from './alertGrant.js';
import {
  FLEET_TRACKING_COLLECTION,
  FLEET_TRACK_MAX_MS,
  type FleetTrackingDeps,
  type TrackedOp,
  type TrackingRecord,
  type TrackingStopReason,
} from './fleetTracking.js';
import { attendanceRef, opRef } from './fleetOpsDocs.js';
import {
  endFleetOpFromTracking,
  recordServerAttendance,
  refused,
  gone,
  denied,
} from './fleetOpsStore.js';
import {
  bossRights,
  creatorRights,
  type SharedAttendance,
  type StoredFleetOp,
} from './fleetOps.js';
import type { FleetReadOutcome } from './fleetTracking.js';
import { signedInCharacter } from './actorAuth.js';

export interface TrackingDoc extends TrackingRecord {
  uid: string;
  ownerHash: string;
}

const trackingRef = (db: Firestore, opId: string) =>
  db.collection(FLEET_TRACKING_COLLECTION).doc(opId);

export interface FleetTrackingStartDeps {
  db: Firestore;
  now: () => number;
  grants: AlertGrantStore;
}

export async function startFleetTracking(
  deps: FleetTrackingStartDeps,
  caller: Caller,
  input: { opId: string }
): Promise<{ until: number }> {
  const characterId = signedInCharacter(caller);
  const op = (await opRef(deps.db, input.opId).get()).data() as StoredFleetOp | undefined;
  if (!op || op.deletedAt !== null) throw gone();
  if (!creatorRights(op, [caller], true) && !bossRights(op, [characterId])) throw denied();
  if (op.bossId !== characterId) {
    throw refused('Only the fleet boss Character can be tracked from our server', 'not-boss');
  }
  if (op.endedAt !== null) throw refused('This Fleet Op has ended', 'ended');
  const grant = await deps.grants.get(characterId);
  if (!grant || grant.status !== 'active' || !grantCoversFleet(grant)) {
    throw refused('Allow fleet reading for this Character first', 'no-grant');
  }
  const now = deps.now();
  const doc: TrackingDoc = {
    opId: input.opId,
    characterId,
    uid: caller.uid,
    ownerHash: caller.ownerHash,
    startedAt: now,
    expiresAt: now + FLEET_TRACK_MAX_MS,
    goneReads: 0,
  };
  await trackingRef(deps.db, input.opId).set(doc);
  return { until: doc.expiresAt };
}

export async function stopFleetTracking(
  db: Firestore,
  caller: Caller,
  input: { opId: string },
  release: (characterId: number) => Promise<unknown> = async () => undefined
): Promise<void> {
  const held = (await trackingRef(db, input.opId).get()).data() as TrackingDoc | undefined;
  if (!held) return;
  if (held.uid !== caller.uid || held.ownerHash !== caller.ownerHash) throw denied();
  await trackingRef(db, input.opId).delete();
  await release(held.characterId);
}

export async function getFleetTracking(
  db: Firestore,
  caller: Caller,
  input: { opId: string }
): Promise<{ until: number | null }> {
  const held = (await trackingRef(db, input.opId).get()).data() as TrackingDoc | undefined;
  const mine = held?.uid === caller.uid && held.ownerHash === caller.ownerHash;
  return { until: mine ? held.expiresAt : null };
}

export async function releaseFleetOnlyGrant(
  db: Firestore,
  grants: AlertGrantStore,
  characterId: number,
  drop: (characterId: number) => Promise<unknown>
): Promise<boolean> {
  const grant = await grants.get(characterId);
  if (!grant || !grantCoversFleet(grant) || grant.scopes?.length !== 1) return false;
  const others = await db
    .collection(FLEET_TRACKING_COLLECTION)
    .where('characterId', '==', characterId)
    .limit(1)
    .get();
  if (!others.empty) return false;
  await drop(characterId);
  return true;
}

export interface FleetTrackingRunDeps {
  db: Firestore;
  now: () => number;
  grants: AlertGrantStore;
  refresh: (
    characterId: number
  ) => Promise<{ kind: 'ok'; accessToken: string } | { kind: 'revoked' } | { kind: 'skip' }>;
  readFleet: (
    characterId: number,
    accessToken: string,
    trackedFleetId: number | null
  ) => Promise<FleetReadOutcome>;
  release: (characterId: number) => Promise<unknown>;
  log: FleetTrackingDeps['log'];
}

export function firestoreFleetTracking(deps: FleetTrackingRunDeps): FleetTrackingDeps {
  const { db } = deps;
  return {
    now: deps.now,
    list: async () => {
      const snap = await db.collection(FLEET_TRACKING_COLLECTION).get();
      return snap.docs.map((d) => d.data() as TrackingRecord);
    },
    readOp: async (opId): Promise<TrackedOp | null> => {
      const op = (await opRef(db, opId).get()).data() as StoredFleetOp | undefined;
      return op
        ? {
            bossId: op.bossId,
            startedAt: op.startedAt,
            endedAt: op.endedAt,
            fleetId: op.fleetId,
            deleted: op.deletedAt !== null,
          }
        : null;
    },
    accessToken: async (characterId) => {
      const grant = await deps.grants.get(characterId);
      if (!grant || grant.status !== 'active' || !grantCoversFleet(grant)) return { kind: 'lost' };
      const refreshed = await deps.refresh(characterId);
      if (refreshed.kind === 'ok') return refreshed;
      return refreshed.kind === 'revoked' ? { kind: 'lost' } : { kind: 'retry' };
    },
    readFleet: deps.readFleet,
    readAttendance: async (opId) =>
      ((await attendanceRef(opRef(db, opId)).get()).data() as SharedAttendance | undefined) ?? null,
    store: async (opId, fleetId, attendance) => {
      await recordServerAttendance(db, deps.now(), { opId, fleetId, attendance });
    },
    endOp: (opId, at) => endFleetOpFromTracking(db, opId, at, deps.now()),
    setGoneReads: async (opId, goneReads) => {
      await trackingRef(db, opId).update({ goneReads });
    },
    stop: async (opId: string, reason: TrackingStopReason) => {
      deps.log('Fleet tracking stopped', { opId, reason });
      const held = (await trackingRef(db, opId).get()).data() as TrackingDoc | undefined;
      await trackingRef(db, opId).delete();
      if (held) await deps.release(held.characterId);
    },
    log: deps.log,
  };
}
