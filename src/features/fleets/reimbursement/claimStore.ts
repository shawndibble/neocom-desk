import { db } from '@/db';
import { decideLossClaim, type LossClaim, type LossDecision } from '@/engine/fleets/reimbursement';
import { mergeClaims } from '@/engine/fleets/sync';
import { callableErrorReason } from '@/lib/callableError';
import type { CallableAction } from '../../../../functions/src/callableManifest';
import { changeOp } from '../fleetStore';
import { fleetSyncEnabled, pushFleets } from '../fleetSync';

async function call<Out>(characterId: number, name: CallableAction, data: unknown): Promise<Out> {
  const { callSignedIn } = await import('@/sync/signedInCallable');
  return callSignedIn<unknown, Out>(characterId, name, data);
}

const keep = (opId: string, claim: LossClaim) =>
  changeOp(opId, (op) => ({ claims: mergeClaims(op.claims ?? [], [claim]) }));

async function claimKillmail(
  opId: string,
  characterId: number,
  action: CallableAction,
  killmail: string
): Promise<LossClaim> {
  if (!fleetSyncEnabled()) throw new Error('offline');
  await pushFleets();
  const claim = await call<LossClaim>(characterId, action, { opId, killmail });
  await keep(opId, claim);
  return claim;
}

export const fileLossClaim = (opId: string, characterId: number, killmail: string) =>
  claimKillmail(opId, characterId, 'fileFleetClaimCallable', killmail);

export async function addLossClaim(opId: string, killmail: string): Promise<LossClaim> {
  const op = await db.fleetOps.get(opId);
  if (!op) throw new Error('no op');
  return claimKillmail(opId, op.characterId, 'addFleetClaimCallable', killmail);
}

export async function decideClaim(
  opId: string,
  killmailId: number,
  decision: LossDecision
): Promise<void> {
  const op = await db.fleetOps.get(opId);
  const held = op?.claims?.find((claim) => claim.killmailId === killmailId);
  if (!op || !held) return;
  if (op.server) {
    try {
      const claim = await call<LossClaim>(op.characterId, 'decideFleetClaimCallable', {
        opId,
        killmailId,
        decision,
      });
      await keep(opId, claim);
      return;
    } catch (error) {
      if (callableErrorReason(error) !== 'no-op') throw error;
    }
  }
  const next = decideLossClaim(held, decision, Date.now());
  if (next) await keep(opId, next);
}
