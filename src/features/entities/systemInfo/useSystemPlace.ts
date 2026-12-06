import { useCallback } from 'react';
import { loadSov } from '@/features/travel/starMap/layers/sovLayer';
import { loadStarMapModel } from '@/features/travel/starMap/useStarMapModel';
import { useKeyedLoad } from '@/lib/useAsyncLoad';

export interface SystemPlace {
  constellation: string | null;
  sovereignty: string | null;
}

export function useSystemPlace(systemId: number): SystemPlace {
  const read = useCallback(async (): Promise<SystemPlace> => {
    const [model, sov] = await Promise.all([
      loadStarMapModel().catch(() => null),
      loadSov().catch(() => null),
    ]);
    const system = model?.byId.get(systemId);
    return {
      constellation: system ? model!.constellationName(system.constellationId) || null : null,
      sovereignty: sov?.values.get(systemId)?.name ?? null,
    };
  }, [systemId]);
  return useKeyedLoad(String(systemId), read).data ?? { constellation: null, sovereignty: null };
}
