import { useCallback } from 'react';
import type { IndustryActivity } from '@/engine/industry/types';
import { cheaperNearbySystems } from '@/engine/industry/cheaperNearbySystems';
import { costIndexEligibility } from '@/engine/industry/costIndexEligibility';
import { useKeyedLoad } from '@/lib/useAsyncLoad';
import { loadJumpGraph } from '@/sde/jumpGraph';
import { loadSolarSystemsById } from '@/sde/solarSystems';
import { loadNpcIndustrySystems } from '@/market/industryFacilities';
import { loadSystemCostIndices } from './marketData';

export interface NearbyCostIndex {
  id: number;
  name: string;
  security: number;
  jumps: number;
  index: number;
  npcStation: boolean;
}

async function loadCheaperNearby(
  systemId: number,
  activity: IndustryActivity,
  index: number
): Promise<NearbyCostIndex[]> {
  const [graph, systems, indices, npcSystems] = await Promise.all([
    loadJumpGraph().catch(() => undefined),
    loadSolarSystemsById().catch(() => null),
    loadSystemCostIndices(activity).catch(() => null),
    activity === 'reaction' ? Promise.resolve(null) : loadNpcIndustrySystems(),
  ]);
  if (!graph || !systems || !indices) return [];
  const eligible = costIndexEligibility(activity, npcSystems);
  const found = cheaperNearbySystems(graph, systemId, indices, index, {
    isEligible: (id) => eligible(id, systems.get(id)?.security),
  });
  return found.flatMap(({ systemId: id, jumps, index: value }) => {
    const system = systems.get(id);
    return system
      ? [
          {
            id,
            name: system.name,
            security: system.security,
            jumps,
            index: value,
            npcStation: npcSystems?.has(id) ?? false,
          },
        ]
      : [];
  });
}

export function useCheaperNearbySystems(
  systemId: number | undefined,
  activity: IndustryActivity,
  index: number | null
): NearbyCostIndex[] {
  const key = systemId === undefined || index === null ? null : `${systemId}:${activity}:${index}`;
  const loader = useCallback(
    () =>
      systemId === undefined || index === null
        ? Promise.resolve([])
        : loadCheaperNearby(systemId, activity, index),
    [systemId, activity, index]
  );
  const load = useKeyedLoad(key, loader);
  return load.status === 'ready' ? load.data : [];
}
