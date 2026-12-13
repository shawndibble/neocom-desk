import { HttpsError } from 'firebase-functions/v2/https';
import { signedInCharacter, type Caller } from './actorAuth.js';
import {
  FLEET_CLAIM_THROTTLE_COLLECTION,
  creatorRights,
  type SharedAttendance,
  type StoredFleetOp,
} from './fleetOps.js';
import { attendanceRef, claimsCollection, opRef, union } from './fleetOpsDocs.js';
import { isAudienceMember, nextStamp, type FleetDeps } from './fleetOpsStore.js';
import {
  REIMBURSEMENT_LIMITS,
  claimRefusal,
  claimWindowClosed,
  decideLossClaim,
  pilotSeen,
  type ClaimRefusal,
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

async function readLoss(deps: FleetClaimDeps, ref: KillmailRef) {
  const zkill = await softZkill(deps.killmails, ref.killmailId);
  const hash = ref.hash ?? zkill.hash;
  if (!hash) {
    throw new HttpsError('unavailable', 'Could not look up that killmail', {
      reason: 'hash-unavailable',
    });
  }
  const km = await deps.killmails.killmail(ref.killmailId, hash);
  const [classId, appraised] = await Promise.all([
    deps.killmails.shipGroupId(km.victim.shipTypeId),
    softJita(deps.killmails, appraisalItems(km.victim)),
  ]);
  const value = zkill.totalValue ?? appraised;
  return {
    victimId: km.victim.characterId,
    loss: {
      killmailHash: hash,
      killedAt: km.killedAt,
      shipTypeId: km.victim.shipTypeId,
      classId,
      valueIsk: value === null ? null : Math.floor(value),
      appraisalIsk: appraised === null ? null : Math.floor(appraised),
    },
  };
}

const alreadyClaimed = () =>
  new HttpsError('already-exists', 'This loss is already claimed', { reason: 'already-claimed' });

const REFUSALS: Record<ClaimRefusal, [message: string, reason: string]> = {
  'not-seen': ['This pilot was not seen on the Fleet Op', 'not-on-op'],
  'outside-op': ['That loss was not during this Fleet Op', 'outside-op'],
  'outside-window': ['The claim window for that loss has closed', 'outside-window'],
};

const refuse = (refusal: ClaimRefusal) => refused(...REFUSALS[refusal]);

async function claimantName(deps: FleetClaimDeps, characterId: number): Promise<string> {
  const name = (await deps.characterNames([characterId])).get(characterId);
  if (name === undefined) throw new HttpsError('unavailable', 'ESI sent no Character name');
  return name;
}

async function writeClaim(
  deps: FleetClaimDeps,
  opId: string,
  claim: LossClaim,
  blocks: (held: LossClaim) => boolean,
  perPilot: number
): Promise<LossClaim> {
  const ref = opRef(deps.db, opId);
  const claimRef = claimsCollection(ref).doc(String(claim.killmailId));
  return deps.db.runTransaction(async (tx) => {
    const op = (await tx.get(ref)).data() as StoredFleetOp | undefined;
    if (!op || op.deletedAt !== null) throw gone();
    const held = await tx.get(claimRef);
    if (held.exists && blocks(held.data() as LossClaim)) throw alreadyClaimed();
    if (!held.exists) {
      const all = await tx.get(claimsCollection(ref).select('characterId'));
      const own = all.docs.filter((doc) => doc.get('characterId') === claim.characterId);
      if (all.size >= REIMBURSEMENT_LIMITS.claimsPerOp || own.length >= perPilot) {
        throw new HttpsError('resource-exhausted', 'This Fleet Op takes no more claims', {
          reason: 'too-many-claims',
        });
      }
    }
    tx.set(claimRef, claim);
    tx.update(ref, {
      watcherIds: union(op.watcherIds, [claim.characterId]),
      updatedAt: nextStamp(deps.now(), op.updatedAt),
    });
    return claim;
  });
}

const pendingClaim = (
  deps: FleetClaimDeps,
  characterId: number,
  name: string,
  killmailId: number,
  loss: Awaited<ReturnType<typeof readLoss>>['loss']
): LossClaim => ({
  characterId,
  name,
  killmailId,
  ...loss,
  filedAt: deps.now(),
  state: 'pending',
  amountIsk: null,
  reason: null,
  decidedAt: null,
  paidAt: null,
});

const heldClaim = async (deps: FleetClaimDeps, opId: string, killmailId: number) =>
  (await claimsCollection(opRef(deps.db, opId)).doc(String(killmailId)).get()).data() as
    LossClaim | undefined;

export async function fileFleetClaim(
  deps: FleetClaimDeps,
  caller: Caller,
  input: { opId: string; ref: KillmailRef }
): Promise<LossClaim> {
  const characterId = signedInCharacter(caller);
  const before = await claimableOp(deps, input.opId);
  if (before.startedAt === null) {
    throw refused('This Fleet Op has not run', 'not-run');
  }
  const attendance =
    ((await attendanceRef(opRef(deps.db, input.opId)).get()).data() as
      SharedAttendance | undefined) ?? null;
  if (!pilotSeen(attendance, characterId)) {
    const viewer = { uid: caller.uid, ownerHash: caller.ownerHash, characterId };
    const linked =
      before.watcherIds.includes(characterId) ||
      (await isAudienceMember(deps, viewer, before.audience));
    if (!linked || !attendance?.gaps.length) throw refuse('not-seen');
  }
  const terms = before.reimbursement!;
  const window = { startedAt: before.startedAt, endedAt: before.endedAt, attendance };
  if (claimWindowClosed(window, terms.windowDays, deps.now())) throw refuse('outside-window');
  const blocks = (held: LossClaim) => held.state !== 'rejected';
  const taken = await heldClaim(deps, input.opId, input.ref.killmailId);
  if (taken && blocks(taken)) throw alreadyClaimed();
  await takeSlot(deps, input.opId, characterId);
  const { victimId, loss } = await readLoss(deps, input.ref);
  if (victimId !== characterId) {
    throw new HttpsError('permission-denied', 'You can only claim your own losses', {
      reason: 'not-your-loss',
    });
  }
  const refusal = claimRefusal(window, terms, { characterId, killedAt: loss.killedAt }, deps.now());
  if (refusal) throw refuse(refusal);
  const name = await claimantName(deps, characterId);
  const claim = pendingClaim(deps, characterId, name, input.ref.killmailId, loss);
  return writeClaim(deps, input.opId, claim, blocks, REIMBURSEMENT_LIMITS.claimsPerPilot);
}

const notYours = () =>
  new HttpsError('permission-denied', 'This Fleet Op is not yours to change', {
    reason: 'not-yours',
  });

export async function addFleetClaim(
  deps: FleetClaimDeps,
  caller: Caller,
  input: { opId: string; ref: KillmailRef }
): Promise<LossClaim> {
  const characterId = signedInCharacter(caller);
  const op = await claimableOp(deps, input.opId);
  const viewer = { uid: caller.uid, ownerHash: caller.ownerHash, characterId };
  const member = await isAudienceMember(deps, viewer, op.audience);
  if (!creatorRights(op, [caller], member)) throw notYours();
  if (await heldClaim(deps, input.opId, input.ref.killmailId)) throw alreadyClaimed();
  await takeSlot(deps, input.opId, characterId);
  const { victimId, loss } = await readLoss(deps, input.ref);
  if (victimId === null) throw refused('That killmail has no pilot', 'no-pilot');
  const name = await claimantName(deps, victimId);
  const claim: LossClaim = {
    ...pendingClaim(deps, victimId, name, input.ref.killmailId, loss),
    addedByCreator: true,
  };
  return writeClaim(deps, input.opId, claim, () => true, REIMBURSEMENT_LIMITS.claimsPerOp);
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
    if (!creatorRights(op, [caller], member)) throw notYours();
    const held = (await tx.get(claimRef)).data() as LossClaim | undefined;
    if (!held) throw new HttpsError('not-found', 'No such claim', { reason: 'no-claim' });
    const next = decideLossClaim(held, input.decision, deps.now());
    if (!next) throw refused('That claim has moved on', 'claim-moved');
    tx.set(claimRef, next);
    tx.update(ref, { updatedAt: nextStamp(deps.now(), op.updatedAt) });
    return next;
  });
}
