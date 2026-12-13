import { useCallback } from 'react';
import { ATTACKER_CAP, capAttackers } from '@/engine/route/recentKills';
import { resolveNames } from '@/features/character/names';
import { loadRegionName } from '@/features/places';
import { idSetKey } from '@/lib/idSetKey';
import { NO_NAMES } from '@/lib/emptyCollections';
import { useKeptLoad, useKeyedLoad } from '@/lib/useAsyncLoad';
import type { KillmailDetail } from '@/lib/zkillboard';
import { lookupSolarSystem } from '@/sde/solarSystems';

export function useKillReport(detail: KillmailDetail) {
  const ranked = [...(detail.attackers ?? [])].sort((a, b) => (b.damage ?? 0) - (a.damage ?? 0));
  const { shown, more } = capAttackers(ranked, ATTACKER_CAP);
  const key = idSetKey(
    [detail.victimParty, ...shown]
      .flatMap((party) => [party.characterId, party.corporationId, party.allianceId])
      .concat(detail.systemId)
      .filter((id): id is number => id != null)
  );
  const loadNames = useCallback(
    () => (key === '' ? Promise.resolve(NO_NAMES) : resolveNames(key.split(',').map(Number))),
    [key]
  );
  const names: ReadonlyMap<number, string> =
    useKeptLoad(useKeyedLoad(key, loadNames)).data ?? NO_NAMES;

  const { systemId } = detail;
  const loadPlace = useCallback(async () => {
    const system = await lookupSolarSystem(systemId ?? 0);
    return system && { ...system, region: await loadRegionName(system.regionId) };
  }, [systemId]);
  const place = useKeyedLoad(systemId === null ? null : String(systemId), loadPlace).data ?? null;

  return { shown, more, total: ranked.length, names, place };
}

export type KillReportData = ReturnType<typeof useKillReport>;
