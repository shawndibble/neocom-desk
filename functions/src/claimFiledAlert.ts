import { OFFICER_NOTIFY_MAX, recentEditorIds } from './officerNotify.js';
import type { ClaimFiledFire } from './serverEvents.js';

export const CLAIM_NOTIFY_BUDGET_MS = 3000;

interface FiledClaim {
  killmailId: number;
  characterId: number;
  pilotName: string;
  filedAt: number;
}

export function srpClaimFiledFires(
  officers: readonly unknown[],
  corporationId: number,
  claim: FiledClaim,
  now: number
): ClaimFiledFire[] {
  return recentEditorIds(officers, now)
    .filter((id) => id !== claim.characterId)
    .slice(0, OFFICER_NOTIFY_MAX)
    .map((characterId) => ({
      eventId: 'claimFiled',
      characterId,
      kind: 'srp',
      killmailId: claim.killmailId,
      pilotName: claim.pilotName,
      filedAt: claim.filedAt,
      corporationId,
    }));
}

export function lossClaimFiledFire(
  op: { id: string; name: string; creatorId: number },
  claim: FiledClaim
): ClaimFiledFire | null {
  if (op.creatorId === claim.characterId) return null;
  return {
    eventId: 'claimFiled',
    characterId: op.creatorId,
    kind: 'loss',
    killmailId: claim.killmailId,
    pilotName: claim.pilotName,
    filedAt: claim.filedAt,
    opId: op.id,
    opName: op.name,
  };
}
