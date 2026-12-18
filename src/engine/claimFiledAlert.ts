interface ClaimFiledBase {
  eventId: 'claimFiled';
  characterId: number;
  killmailId: number;
  pilotName: string;
  filedAt: number;
}

export interface SrpClaimFiledFire extends ClaimFiledBase {
  kind: 'srp';
  corporationId: number;
}

export interface LossClaimFiledFire extends ClaimFiledBase {
  kind: 'loss';
  opId: string;
  opName: string;
}

export type ClaimFiledFire = SrpClaimFiledFire | LossClaimFiledFire;

export function claimFiledKey(fire: ClaimFiledFire): string {
  return [
    fire.characterId,
    fire.eventId,
    fire.kind,
    fire.kind === 'srp' ? fire.corporationId : fire.opId,
    fire.killmailId,
    fire.filedAt,
  ].join(':');
}

export function claimFiledPath(fire: ClaimFiledFire): string {
  return fire.kind === 'srp'
    ? `/corp/srp?claim=${fire.killmailId}`
    : `/fleets/${encodeURIComponent(fire.opId)}?tab=summary`;
}

export function claimFiledPathOfKey(key: string): string | undefined {
  const [, , kind, scope, killmail] = key.split(':');
  const killmailId = Number(killmail);
  if (!Number.isSafeInteger(killmailId) || killmailId <= 0) return undefined;
  if (kind === 'srp') return `/corp/srp?claim=${killmailId}`;
  return kind === 'loss' && scope ? `/fleets/${encodeURIComponent(scope)}?tab=summary` : undefined;
}
