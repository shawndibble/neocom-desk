import { useMemo } from 'react';
import { useAsyncLoad } from '@/lib/useAsyncLoad';
import type { LayerData } from './types';

export interface Feed<V> {
  values: ReadonlyMap<number, V>;
  fetchedAt: Date | null;
}

const NONE = new Map<number, never>();

export function useLayerFeed<V>(load: () => Promise<Feed<V>>): LayerData<V> {
  const { status, data, retry } = useAsyncLoad(load);
  return useMemo<LayerData<V>>(
    () =>
      data !== undefined
        ? { values: data.values, fetchedAt: data.fetchedAt, status: 'ready' }
        : {
            values: NONE,
            fetchedAt: null,
            status: status === 'failed' ? 'failed' : 'loading',
            retry,
          },
    [status, data, retry]
  );
}
