import { FieldValue, type DocumentReference, type Firestore } from 'firebase-admin/firestore';
import { commitInBatches } from './commitInBatches.js';
import {
  FLEET_ATTENDANCE_COLLECTION,
  FLEET_ATTENDANCE_DOC,
  FLEET_CLAIMS_COLLECTION,
  FLEET_CLAIM_THROTTLE_COLLECTION,
  FLEET_OPS_COLLECTION,
  FLEET_OP_LIMITS,
  FLEET_SIGNUPS_COLLECTION,
  FLEET_WAITLIST_COLLECTION,
  type FleetList,
  type StoredFleetOp,
} from './fleetOps.js';

const SWEEP_MAX = 500;

export const opRef = (db: Firestore, opId: string) => db.collection(FLEET_OPS_COLLECTION).doc(opId);

export const listCollection = (ref: DocumentReference, list: FleetList) =>
  ref.collection(list === 'signup' ? FLEET_SIGNUPS_COLLECTION : FLEET_WAITLIST_COLLECTION);

export const attendanceRef = (ref: DocumentReference) =>
  ref.collection(FLEET_ATTENDANCE_COLLECTION).doc(FLEET_ATTENDANCE_DOC);

export const union = (held: readonly number[], add: readonly number[]) =>
  [...new Set([...held, ...add])].slice(0, FLEET_OP_LIMITS.watchers);

export async function clearList(
  db: Firestore,
  ref: DocumentReference,
  list: FleetList
): Promise<void> {
  const docs = await listCollection(ref, list).listDocuments();
  await commitInBatches(
    db,
    docs.map((doc) => (batch) => batch.delete(doc))
  );
}

export const claimsCollection = (ref: DocumentReference) => ref.collection(FLEET_CLAIMS_COLLECTION);

export async function clearClaims(db: Firestore, ref: DocumentReference): Promise<void> {
  const docs = [
    ...(await claimsCollection(ref).listDocuments()),
    ...(await ref.collection(FLEET_CLAIM_THROTTLE_COLLECTION).listDocuments()),
  ];
  await commitInBatches(
    db,
    docs.map((doc) => (batch) => batch.delete(doc))
  );
}

export async function deleteFleetOpsOfAudience(db: Firestore, audienceKey: string): Promise<void> {
  const found = await db
    .collection(FLEET_OPS_COLLECTION)
    .where('audienceKey', '==', audienceKey)
    .get();
  for (const doc of found.docs) await db.recursiveDelete(doc.ref);
}

export async function sweepFleetOps(
  db: Firestore,
  now: number,
  max = SWEEP_MAX
): Promise<{ swept: number; failed: number; truncated: boolean }> {
  const due = await db
    .collection(FLEET_OPS_COLLECTION)
    .where('sweepAt', '<=', now)
    .orderBy('sweepAt')
    .limit(max)
    .get();
  let swept = 0;
  let failed = 0;
  for (const doc of due.docs) {
    const op = doc.data() as StoredFleetOp;
    try {
      if (op.deletedAt !== null || op.endedAt !== null || op.cancelledAt !== null) {
        await db.recursiveDelete(doc.ref);
      } else {
        const signUps = await listCollection(doc.ref, 'signup').listDocuments();
        await attendanceRef(doc.ref).delete();
        const claims = await claimsCollection(doc.ref).select('characterId').get();
        await doc.ref.update({
          sweepAt: FieldValue.delete(),
          attendeeIds: [],
          rosterIds: [],
          watcherIds: union(
            [op.creatorId, op.bossId],
            [
              ...signUps.map((s) => Number(s.id)),
              ...claims.docs.map((d) => Number(d.get('characterId'))),
            ]
          ),
        });
      }
      swept += 1;
    } catch {
      failed += 1;
    }
  }
  return { swept, failed, truncated: due.size === max };
}
