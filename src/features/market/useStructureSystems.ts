import { useCallback, useMemo } from 'react';
import { loadStructureSystemId } from '@/features/character/structures';
import { useKeyedLoad } from '@/lib/useAsyncLoad';
import type { OpenOrdersPageSnapshot } from './openOrdersPageSnapshot';

const NO_SYSTEMS: ReadonlyMap<number, number> = new Map();

export function useStructureSystems(
  snapshot: OpenOrdersPageSnapshot | null
): ReadonlyMap<number, number> {
  const key = useMemo(() => {
    if (!snapshot) return '';
    const pairs = new Set<string>();
    for (const entry of snapshot.openOrders.entries) {
      for (const order of entry.orders) {
        if (!snapshot.npcStations.has(order.location_id))
          pairs.add(`${entry.characterId}:${order.location_id}`);
      }
    }
    return [...pairs].sort().join(',');
  }, [snapshot]);
  const load = useCallback(async () => {
    const pairs = key.split(',').map((pair) => pair.split(':').map(Number));
    const systems = await Promise.all(
      pairs.map(([characterId, structureId]) =>
        loadStructureSystemId(characterId, structureId).catch(() => null)
      )
    );
    return new Map(
      pairs.flatMap(([, structureId], i) => {
        const systemId = systems[i];
        return systemId === null ? [] : [[structureId, systemId] as const];
      })
    );
  }, [key]);
  return useKeyedLoad(key === '' ? null : key, load).data ?? NO_SYSTEMS;
}
