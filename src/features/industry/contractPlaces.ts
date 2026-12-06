import { useCallback } from 'react';
import { loadContractLocationInfo } from '@/features/bpcContracts/blueprintLocation';
import { idSetKey } from '@/lib/idSetKey';
import { useKeptLoad, useKeyedLoad } from '@/lib/useAsyncLoad';

export interface ContractPlace {
  name: string | null;
  systemId: number | null;
}

export function useIdLookup<T>(
  ids: readonly number[],
  load: (id: number) => Promise<T>
): ReadonlyMap<number, T> | null {
  const key = idSetKey(ids);
  const loader = useCallback(async () => {
    const list = key === '' ? [] : key.split(',').map(Number);
    const entries = await Promise.all(
      list.map(async (id) => [id, await load(id).catch(() => null)] as const)
    );
    return new Map(
      entries.flatMap(([id, value]) => (value === null ? [] : [[id, value] as const]))
    );
  }, [key, load]);
  return useKeptLoad(useKeyedLoad(key, loader)).data ?? null;
}

export async function loadContractPlace(id: number): Promise<ContractPlace> {
  const info = await loadContractLocationInfo(id);
  return { name: info.name, systemId: info.systemId ?? null };
}
