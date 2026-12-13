import type { LossClaim } from '../../../functions/src/fleetReimbursement';
import { DAY_MS, MINUTE_MS } from '@/lib/age';
import type { FleetOp } from './types';

export * from '../../../functions/src/fleetReimbursement';

export type LossClaimFlag = 'not-seen' | 'other-hull' | 'outside-window' | 'outside-op';

const OP_SLACK_MS = 5 * MINUTE_MS;

export function claimFlags(op: FleetOp, claim: LossClaim, now: number): LossClaimFlag[] {
  const spans = op.attendance.pilots.find((p) => p.characterId === claim.characterId)?.spans ?? [];
  const flags: LossClaimFlag[] = [];
  if (spans.length === 0) flags.push('not-seen');
  else if (!spans.some((span) => span.shipTypeId === claim.shipTypeId)) flags.push('other-hull');
  const terms = op.reimbursement;
  if (terms && claim.filedAt - claim.killedAt > terms.windowDays * DAY_MS) {
    flags.push('outside-window');
  }
  if (
    op.startedAt === null ||
    claim.killedAt < op.startedAt - OP_SLACK_MS ||
    claim.killedAt > (op.endedAt ?? now) + OP_SLACK_MS
  ) {
    flags.push('outside-op');
  }
  return flags;
}
