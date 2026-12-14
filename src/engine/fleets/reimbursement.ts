import { duringOp, pilotSeen, type LossClaim } from '../../../functions/src/fleetReimbursement';
import { DAY_MS } from '@/lib/age';
import { attendanceFlags } from './lossOp';
import type { FleetOp } from './types';

export * from '../../../functions/src/fleetReimbursement';

export type LossClaimFlag =
  'not-tracked' | 'not-seen' | 'other-hull' | 'tracking-gap' | 'outside-window' | 'outside-op';

function pilotFlags(op: FleetOp, claim: LossClaim, now: number): LossClaimFlag[] {
  if (op.startedAt === null) return ['not-tracked'];
  const outside = !duringOp(op, claim.killedAt, now);
  const redundant = outside && pilotSeen(op.attendance, claim.characterId);
  const flags: LossClaimFlag[] = attendanceFlags(
    op,
    { ...claim, hullTypeId: claim.shipTypeId },
    now
  ).filter((flag) => !(redundant && flag === 'not-seen'));
  if (outside) flags.push('outside-op');
  return flags;
}

export function claimFlags(op: FleetOp, claim: LossClaim, now: number): LossClaimFlag[] {
  const flags = pilotFlags(op, claim, now);
  const terms = op.reimbursement;
  if (terms && claim.filedAt - claim.killedAt > terms.windowDays * DAY_MS) {
    flags.push('outside-window');
  }
  return flags;
}
