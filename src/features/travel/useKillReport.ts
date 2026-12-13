import { useCallback } from 'react';
import { capAttackers } from '@/engine/route/recentKills';
import { resolveNames } from '@/features/character/names';
import { useKeyedLoad } from '@/lib/useAsyncLoad';
import type { KillmailDetail } from '@/lib/zkillboard';
import { loadStarMapModel } from './starMap/useStarMapModel';

export const ATTACKER_CAP = 15;

export function rankedAttackers(detail: KillmailDetail) {
  return [...(detail.attackers ?? [])].sort((a, b) => (b.damage ?? 0) - (a.damage ?? 0));
}

function reportIds(detail: KillmailDetail): number[] {
  const ranked = rankedAttackers(detail);
  const attackers = capAttackers(ranked, ATTACKER_CAP).shown;
  const ids = [detail.victimParty, ...attackers].flatMap((party) => [
    party.characterId,
    party.corporationId,
    party.allianceId,
  ]);
  ids.push(detail.systemId);
  return [...new Set(ids.filter((id): id is number => id != null))].sort((a, b) => a - b);
}

export function useKillReport(detail: KillmailDetail | null) {
  const key = detail === null ? '' : reportIds(detail).join(',');
  const loadNames = useCallback(() => resolveNames(key.split(',').map(Number)), [key]);
  const names: ReadonlyMap<number, string> =
    useKeyedLoad(key === '' ? null : key, loadNames).data ?? new Map();

  const systemId = detail?.systemId ?? null;
  const loadPlace = useCallback(async () => {
    const model = await loadStarMapModel();
    const system = model.byId.get(systemId ?? 0);
    return system ? { security: system.security, region: model.regionName(system.regionId) } : null;
  }, [systemId]);
  const place = useKeyedLoad(systemId === null ? null : String(systemId), loadPlace).data ?? null;

  return { names, place };
}

export type KillReportData = ReturnType<typeof useKillReport>;
