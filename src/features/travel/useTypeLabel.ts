import { useMemo } from 'react';
import { useResolvedTypeNames } from '@/features/fittings/resolvedTypeNames';
import { loadTypes } from '@/sde/loadSde';
import { useAsyncLoad } from '@/lib/useAsyncLoad';

export type TypeLabel = (typeId: number) => string;

export function useTypeLabel(): TypeLabel | null {
  const { status, data } = useAsyncLoad(loadTypes);
  const resolved = useResolvedTypeNames();
  return useMemo<TypeLabel | null>(() => {
    const fallback = (id: number) => resolved.get(id) ?? `#${id}`;
    if (status === 'ready') return (id: number) => data[String(id)]?.name ?? fallback(id);
    return status === 'failed' ? fallback : null;
  }, [status, data, resolved]);
}
