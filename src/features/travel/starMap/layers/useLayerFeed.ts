import { useMemo } from 'react';
import { useAsyncLoad } from '@/lib/useAsyncLoad';
import type { LayerData } from './types';

export interface Feed<V> {
  values: ReadonlyMap<number, V>;
  fetchedAt: Date | null;
}

const NONE = new Map<number, never>();

export function useLayerFeed<V>(load: () => Promise<Feed<V>>): LayerData<V> {
  const loaded = useAsyncLoad(load);
  return useMemo<LayerData<V>>(
    () =>
      loaded.status === 'ready'
        ? { values: loaded.data.values, fetchedAt: loaded.data.fetchedAt, status: 'ready' }
        : {
            values: NONE,
            fetchedAt: null,
            status: loaded.status === 'failed' ? 'failed' : 'loading',
            retry: loaded.retry,
          },
    [loaded]
  );
}
