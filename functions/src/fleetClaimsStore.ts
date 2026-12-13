import { HttpsError } from 'firebase-functions/v2/https';
import { signedInCharacter, type Caller } from './actorAuth.js';
import { FLEET_CLAIM_THROTTLE_COLLECTION, creatorRights, type StoredFleetOp } from './fleetOps.js';
import { claimsCollection, opRef, union } from './fleetOpsDocs.js';
import { isAudienceMember, nextStamp, type FleetDeps } from './fleetOpsStore.js';
import {
  REIMBURSEMENT_LIMITS,
  decideLossClaim,
  type LossClaim,
  type LossDecision,
} from './fleetReimbursement.js';
import { appraisalItems, type KillmailRef, type SrpKillmailSource } from './srpKillmail.js';
import { softJita, softZkill } from './srpStore.js';
import { nextThrottle, type ThrottleState } from './srpThrottle.js';

export interface FleetClaimDeps extends FleetDeps {
  killmails: SrpKillmailSource;
}

const gone = () => new HttpsError('not-found', 'Fleet Op not found', { reason: 'no-op' });
const refused = (message: string, reason: string) =>
  new HttpsError('failed-precondition', message, { reason });

async function claimableOp(deps: FleetClaimDeps, opId: string): Promise<StoredFleetOp> {
  const op = (await opRef(deps.db, opId).get()).data() as StoredFleetOp | undefined;
  if (!op || op.deletedAt !== null) throw gone();
  if (!op.reimbursement) {
    throw refused('This Fleet Op reimburses no losses', 'no-reimbursement');
  }
  if (op.startedAt === null || op.cancelledAt !== null) {
    throw refused('This Fleet Op has not run', 'not-run');
  }
  return op;
}

async function takeSlot(deps: FleetClaimDeps, opId: string, characterId: number): Promise<void> {
  const ref = opRef(deps.db, opId)
    .collection(FLEET_CLAIM_THROTTLE_COLLECTION)
    .doc(String(characterId));
  const allowed = await deps.db.runTransaction(async (tx) => {
    const step = nextThrottle((await tx.get(ref)).data() as ThrottleState | undefined, deps.now());
    if (step.allowed) tx.set(ref, step.state);
    return step.allowed;
  });
  if (!allowed) {
    throw new HttpsError('resource-exhausted', 'Too many killmail lookups', {
      reason: 'rate-limited',
    });
  }
}

async function readOwnLoss(deps: FleetClaimDeps, characterId: number, ref: KillmailRef) {
  const zkill = await softZkill(deps.killmails, ref.killmailId);
  const hash = ref.hash ?? zkill.hash;
  if (!hash) {
    throw new HttpsError('unavailable', 'Could not look up that killmail', {
      reason: 'hash-unavailable',
    });
  }
  const km = await deps.killmails.killmail(ref.killmailId, hash);
  if (km.victim.characterId !== characterId) {
    throw new HttpsError('permission-denied', 'You can only claim your own losses', {
      reason: 'not-your-loss',
    });
  }
  const [classId, valueIsk] = await Promise.all([
    deps.killmails.shipGroupId(km.victim.shipTypeId),
    zkill.totalValue ?? softJita(deps.killmails, appraisalItems(km.victim)),
  ]);
  return {
    killmailHash: hash,
    killedAt: km.killedAt,
    shipTypeId: km.victim.shipTypeId,
    classId,
    valueIsk: valueIsk === null ? null : Math.floor(valueIsk),
  };
}

export async function fileFleetClaim(
  deps: FleetClaimDeps,
  caller: Caller,
  input: { opId: string; ref: KillmailRef }
): Promise<LossClaim> {
  const characterId = signedInCharacter(caller);
  const before = await claimableOp(deps, input.opId);
  const onOp =
    before.watcherIds.includes(characterId) ||
    before.attendeeIds.includes(characterId) ||
    (await isAudienceMember(
      deps,
      { uid: caller.uid, ownerHash: caller.ownerHash, characterId },
      before.audience
    ));
  if (!onOp) {
    throw new HttpsError('permission-denied', 'You were not on this Fleet Op', {
      reason: 'not-on-op',
    });
  }
  const ref = opRef(deps.db, input.opId);
  const claimRef = claimsCollection(ref).doc(String(input.ref.killmailId));
  const taken = (data: unknown) => {
    if (data !== undefined && (data as LossClaim).state !== 'rejected') {
      throw new HttpsError('already-exists', 'This loss is already claimed', {
        reason: 'already-claimed',
      });
    }
  };
  taken((await claimRef.get()).data());
  await takeSlot(deps, input.opId, characterId);
  const loss = await readOwnLoss(deps, characterId, input.ref);
  const name = (await deps.characterNames([characterId])).get(characterId);
  if (name === undefined) throw new HttpsError('unavailable', 'ESI sent no Character name');

  return deps.db.runTransaction(async (tx) => {
    const op = (await tx.get(ref)).data() as StoredFleetOp | undefined;
    if (!op || op.deletedAt !== null) throw gone();
    const held = await tx.get(claimRef);
    taken(held.data());
    if (!held.exists) {
      const all = await tx.get(claimsCollection(ref).select('characterId'));
      const own = all.docs.filter((doc) => doc.get('characterId') === characterId);
      if (
        all.size >= REIMBURSEMENT_LIMITS.claimsPerOp ||
        own.length >= REIMBURSEMENT_LIMITS.claimsPerPilot
      ) {
        throw new HttpsError('resource-exhausted', 'This Fleet Op takes no more claims', {
          reason: 'too-many-claims',
        });
      }
    }
    const claim: LossClaim = {
      characterId,
      name,
      killmailId: input.ref.killmailId,
      ...loss,
      filedAt: deps.now(),
      state: 'pending',
      amountIsk: null,
      reason: null,
      decidedAt: null,
      paidAt: null,
    };
    tx.set(claimRef, claim);
    tx.update(ref, {
      watcherIds: union(op.watcherIds, [characterId]),
      updatedAt: nextStamp(deps.now(), op.updatedAt),
    });
    return claim;
  });
}

export async function decideFleetClaim(
  deps: FleetClaimDeps,
  caller: Caller,
  input: { opId: string; killmailId: number; decision: LossDecision }
): Promise<LossClaim> {
  const viewer = {
    uid: caller.uid,
    ownerHash: caller.ownerHash,
    characterId: signedInCharacter(caller),
  };
  const ref = opRef(deps.db, input.opId);
  const before = (await ref.get()).data() as StoredFleetOp | undefined;
  if (!before || before.deletedAt !== null) throw gone();
  const member = await isAudienceMember(deps, viewer, before.audience);
  const claimRef = claimsCollection(ref).doc(String(input.killmailId));

  return deps.db.runTransaction(async (tx) => {
    const op = (await tx.get(ref)).data() as StoredFleetOp | undefined;
    if (!op || op.deletedAt !== null) throw gone();
    if (!creatorRights(op, [caller], member)) {
      throw new HttpsError('permission-denied', 'This Fleet Op is not yours to change', {
        reason: 'not-yours',
      });
    }
    const held = (await tx.get(claimRef)).data() as LossClaim | undefined;
    if (!held) throw new HttpsError('not-found', 'No such claim', { reason: 'no-claim' });
    const next = decideLossClaim(held, input.decision, deps.now());
    if (!next) throw refused('That claim has moved on', 'claim-moved');
    tx.set(claimRef, next);
    tx.update(ref, { updatedAt: nextStamp(deps.now(), op.updatedAt) });
    return next;
  });
}
