import { useCallback } from 'react';
import { useTypeNames } from '@/features/character/useTypeNames';
import { useKeyedLoad } from '@/lib/useAsyncLoad';
import { loadSolarSystemsById } from '@/sde/solarSystems';

const NONE: ReadonlyMap<number, string> = new Map();

export interface KillNames {
  typeNames: ReadonlyMap<number, string>;
  systemNames: ReadonlyMap<number, string>;
}

export function useKillNames(shipIds: readonly number[], withSystems: boolean): KillNames {
  const typeNames = useTypeNames(shipIds);
  const loader = useCallback(async () => {
    const byId = await loadSolarSystemsById();
    return new Map([...(byId ?? new Map()).entries()].map(([id, entry]) => [id, entry.name]));
  }, []);
  const { data } = useKeyedLoad(withSystems ? 'systems' : null, loader);
  return { typeNames, systemNames: data ?? NONE };
}
