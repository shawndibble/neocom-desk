import { killmailVictimToLoadResult } from '@/engine/fittings/linkLoader';
import { toLoadOutcome } from '@/engine/fittings/load';
import { resolveTypeNames } from '@/features/fittings/resolvedTypeNames';
import type { Fitting } from '@/engine/fittings/types';
import { killItemGroups, type KillItemGroup } from '@/engine/losses/killItems';
import { getKillmail } from '@/esi/endpoints';
import { fetchKillmailHash, readKillmailDetail, type KillmailDetail } from '@/lib/zkillboard';
import { loadFittingSlots, typeName } from '@/sde/loadSde';

export type KillmailFitResult =
  | { ok: true; detail: KillmailDetail; fitting: Fitting | null; items: KillItemGroup[] }
  | { ok: false };

function killTypeIds({ victim, attackers }: KillmailDetail): number[] {
  return [
    victim.ship_type_id,
    ...(victim.items ?? []).map((item) => item.item_type_id),
    ...(attackers ?? []).flatMap((attacker) => [attacker.shipTypeId, attacker.weaponTypeId]),
  ].filter((id): id is number => id !== undefined);
}

export interface KillmailRequest {
  killmailId: number;
  hash?: string;
  detail?: KillmailDetail | null;
}

async function resolveHash(killmailId: number): Promise<string | null> {
  const lookup = await fetchKillmailHash(killmailId);
  return lookup.status === 'ok' ? lookup.hash : null;
}

async function resolveDetail(request: KillmailRequest): Promise<KillmailDetail | null> {
  if (request.detail) return request.detail;
  try {
    const hash = request.hash ?? (await resolveHash(request.killmailId));
    if (hash === null) return null;
    return readKillmailDetail((await getKillmail(request.killmailId, hash)).data);
  } catch {
    return null;
  }
}

export async function loadKillmailFit(request: KillmailRequest): Promise<KillmailFitResult> {
  const detail = await resolveDetail(request);
  if (detail === null) return { ok: false };
  resolveTypeNames(killTypeIds(detail));
  try {
    const slots = await loadFittingSlots();
    const parts = killmailVictimToLoadResult(detail.victim, slots);
    const outcome = toLoadOutcome(parts, await typeName(detail.victim.ship_type_id), 'text');
    const items = killItemGroups(detail.victim, slots);
    return {
      ok: true,
      detail,
      fitting: outcome.kind === 'fitting' ? outcome.fitting : null,
      items,
    };
  } catch {
    return { ok: false };
  }
}
