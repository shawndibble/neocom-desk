export interface ClaimFiledFire {
  eventId: 'claimFiled';
  characterId: number;
  kind: 'srp' | 'loss';
  killmailId: number;
  pilotName: string;
  filedAt: number;
  corporationId?: number;
  opId?: string;
  opName?: string;
}

export function claimFiledKey(fire: ClaimFiledFire): string {
  return [
    fire.characterId,
    fire.eventId,
    fire.kind,
    fire.opId ?? fire.corporationId ?? '',
    fire.killmailId,
    fire.filedAt,
  ].join(':');
}

export function claimFiledPath(
  fire: Pick<ClaimFiledFire, 'kind' | 'killmailId' | 'opId'>
): string | undefined {
  if (!Number.isSafeInteger(fire.killmailId) || fire.killmailId <= 0) return undefined;
  if (fire.kind === 'srp') return `/corp/srp?claim=${fire.killmailId}`;
  return fire.opId ? `/fleets/${encodeURIComponent(fire.opId)}?tab=summary` : undefined;
}

export function claimFiledPathOfKey(key: string): string | undefined {
  const [, , kind, scope, killmail] = key.split(':');
  if (kind !== 'srp' && kind !== 'loss') return undefined;
  return claimFiledPath({ kind, killmailId: Number(killmail), opId: scope });
}
