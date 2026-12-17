import { useCallback, useMemo } from 'react';
import { areaSystems, DEFAULT_AREA_RADIUS, MAX_AREA_RADIUS } from '@/engine/starMap/markedArea';
import type { MapSystem, StarMapModel } from '@/engine/starMap/model';
import { intParam, optionalIdParam } from '@/lib/urlState';
import { useUrlParams } from '@/lib/useUrlState';

export const AREA_PARAMS = {
  area: optionalIdParam(),
  areaJumps: intParam(DEFAULT_AREA_RADIUS, { min: 1, max: MAX_AREA_RADIUS }),
};

export interface MarkedArea {
  centre: MapSystem;
  radius: number;
  systems: ReadonlyMap<number, number>;
}

export function useAreaParams() {
  const [params, setParams] = useUrlParams(AREA_PARAMS);
  const mark = useCallback(
    (systemId: number, areaJumps: number) => setParams({ area: systemId, areaJumps }),
    [setParams]
  );
  const clear = useCallback(
    () => setParams({ area: null, areaJumps: DEFAULT_AREA_RADIUS }),
    [setParams]
  );
  return { centreId: params.area, radius: params.areaJumps, mark, clear };
}

export function useMarkedArea(model: StarMapModel | null): MarkedArea | null {
  const { centreId, radius } = useAreaParams();
  return useMemo(() => {
    const centre = centreId === null ? undefined : model?.byId.get(centreId);
    if (!model || !centre) return null;
    return { centre, radius, systems: areaSystems(model.neighbours, centre.id, radius) };
  }, [model, centreId, radius]);
}
