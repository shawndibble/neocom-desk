import {
  duringOp,
  inTrackingGap,
  pilotSeen,
  type LossClaim,
} from '../../../functions/src/fleetReimbursement';
import { DAY_MS } from '@/lib/age';
import type { FleetOp } from './types';

export * from '../../../functions/src/fleetReimbursement';

export type LossClaimFlag =
  'not-tracked' | 'not-seen' | 'other-hull' | 'tracking-gap' | 'outside-window' | 'outside-op';

function pilotFlags(op: FleetOp, claim: LossClaim, now: number): LossClaimFlag[] {
  if (op.startedAt === null) return ['not-tracked'];
  const flags: LossClaimFlag[] = [];
  if (!pilotSeen(op.attendance, claim.characterId)) flags.push('not-seen');
  else {
    const spans = op.attendance.pilots.find((p) => p.characterId === claim.characterId)!.spans;
    if (!spans.some((span) => span.shipTypeId === claim.shipTypeId)) flags.push('other-hull');
  }
  if (inTrackingGap(op.attendance, claim.killedAt)) flags.push('tracking-gap');
  if (!duringOp(op, claim.killedAt, now)) flags.push('outside-op');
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
