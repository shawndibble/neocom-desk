import { useCallback, useState } from 'react';
import { loadTypeNames } from '@/features/character/typeNames';
import { useKeyedLoad } from '@/lib/useAsyncLoad';

const NO_NAMES: ReadonlyMap<number, string> = new Map();

export function useTypeNames(typeIds: readonly number[]): ReadonlyMap<number, string> {
  const key = [...new Set(typeIds)].sort((a, b) => a - b).join(',') || null;
  const loader = useCallback(
    () => loadTypeNames(key === null ? [] : key.split(',').map(Number)),
    [key]
  );
  const { data } = useKeyedLoad(key, loader);
  const [last, setLast] = useState(NO_NAMES);
  if (data && data !== last) setLast(data);
  return data ?? last;
}
