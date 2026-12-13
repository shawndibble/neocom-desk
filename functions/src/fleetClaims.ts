import { HttpsError } from 'firebase-functions/v2/https';
import { boundedString, record } from './communities.js';
import { parseOpId } from './fleetOps.js';
import { REIMBURSEMENT_LIMITS, type LossClaim, type LossDecision } from './fleetReimbursement.js';
import { intIn, oneOf } from './inputParse.js';
import { parseKillmailRef, type KillmailRef } from './srpKillmail.js';

const MAX_LINK_LENGTH = 500;
const MAX_KILLMAIL_ID = 2_147_483_647;

export function parseFileFleetClaimInput(data: unknown): { opId: string; ref: KillmailRef } {
  const d = record(data);
  return {
    opId: parseOpId(d.opId),
    ref: parseKillmailRef(boundedString(d.killmail, 'killmail', MAX_LINK_LENGTH)),
  };
}

export const parseAddFleetClaimInput = parseFileFleetClaimInput;

function parseDecision(value: unknown): LossDecision {
  const d = record(value);
  const kind = oneOf(d.kind, 'decision.kind', ['approve', 'reject', 'paid'] as const);
  if (kind === 'approve') {
    return { kind, amountIsk: intIn(d.amountIsk, 'amountIsk', 1, REIMBURSEMENT_LIMITS.isk) };
  }
  if (kind === 'reject') {
    return {
      kind,
      reason: boundedString(d.reason, 'reason', REIMBURSEMENT_LIMITS.reason).trim(),
    };
  }
  if (typeof d.paid !== 'boolean') {
    throw new HttpsError('invalid-argument', 'paid must be true or false');
  }
  return { kind, paid: d.paid };
}

export function parseDecideClaimInput(data: unknown) {
  const d = record(data);
  return {
    opId: parseOpId(d.opId),
    killmailId: intIn(d.killmailId, 'killmailId', 1, MAX_KILLMAIL_ID),
    decision: parseDecision(d.decision),
  };
}

export function claimsFor(
  claims: readonly LossClaim[],
  creator: boolean,
  mine: ReadonlySet<number>
): LossClaim[] {
  return claims.filter((claim) => creator || mine.has(claim.characterId));
}
