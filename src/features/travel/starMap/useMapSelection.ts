import { useCallback } from 'react';
import { regionModel } from '@/engine/starMap/regionLayout';
import type { StarMapModel } from '@/engine/starMap/model';

interface MapSelectionParams {
  system: number | null;
  region: number | null;
}

export function useMapSelection(
  map: StarMapModel | null,
  params: MapSelectionParams,
  setParams: (patch: Partial<MapSelectionParams>, options?: { push?: boolean }) => void
) {
  const selected = map && params.system !== null ? (map.byId.get(params.system) ?? null) : null;
  const linkedRegion =
    map && params.region !== null && map.regions.some((r) => r.id === params.region)
      ? params.region
      : null;
  const regionId = linkedRegion !== null && selected ? selected.regionId : linkedRegion;
  const shownMap = map && regionId !== null ? regionModel(map, regionId) : map;
  const select = useCallback(
    (id: number | null) => {
      const system = id === null ? undefined : map?.byId.get(id);
      setParams(
        regionId !== null && system && system.regionId !== regionId
          ? { system: id, region: system.regionId }
          : { system: id }
      );
    },
    [setParams, map, regionId]
  );
  const openRegion = useCallback(
    (id: number) => setParams({ region: id, system: null }, { push: true }),
    [setParams]
  );
  return { selected, regionId, shownMap, select, openRegion, close: () => select(null) };
}
