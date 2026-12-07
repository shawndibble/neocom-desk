import { useCallback, useMemo } from 'react';
import { systemName } from '@/sde/universeRecords';
import { useKeyedLoad } from '@/lib/useAsyncLoad';
import { idsOfKey } from './characterSystems';
import type { OpenOrderRow } from './openOrdersModel';

const NO_NAMES: ReadonlyMap<number, string> = new Map();

export function useSystemNames(rows: readonly OpenOrderRow[]): ReadonlyMap<number, string> {
  const key = useMemo(
    () =>
      [...new Set(rows.flatMap((row) => (row.systemId === null ? [] : [row.systemId])))]
        .sort((a, b) => a - b)
        .join(','),
    [rows]
  );
  const loadNames = useCallback(async () => {
    const ids = idsOfKey(key);
    const names = await Promise.all(ids.map((id) => systemName(id).catch(() => null)));
    return new Map(ids.flatMap((id, i) => (names[i] ? [[id, names[i]] as const] : [])));
  }, [key]);
  const load = useKeyedLoad(key === '' ? null : key, loadNames);
  return load.data ?? NO_NAMES;
}
