import { killmailVictimToLoadResult } from '@/engine/fittings/linkLoader';
import { toLoadOutcome } from '@/engine/fittings/load';
import type { Fitting } from '@/engine/fittings/types';
import { killItemGroups, type KillItemGroup } from '@/engine/losses/killItems';
import { getKillmail } from '@/esi/endpoints';
import { readKillmailDetail, type KillmailDetail, type PilotKillmail } from '@/lib/zkillboard';
import { loadFittingSlots, typeName } from '@/sde/loadSde';

export type KillmailFitResult =
  | { ok: true; detail: KillmailDetail; fitting: Fitting | null; items: KillItemGroup[] }
  | { ok: false };

async function resolveDetail(entry: PilotKillmail): Promise<KillmailDetail | null> {
  if (entry.detail !== null) return entry.detail;
  try {
    return readKillmailDetail((await getKillmail(entry.killmailId, entry.hash)).data);
  } catch {
    return null;
  }
}

export async function loadKillmailFit(entry: PilotKillmail): Promise<KillmailFitResult> {
  const detail = await resolveDetail(entry);
  if (detail === null) return { ok: false };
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
