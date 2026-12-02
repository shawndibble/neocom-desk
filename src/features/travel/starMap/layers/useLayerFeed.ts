import { useMemo } from 'react';
import { STALE_AFTER } from '@/esi/cache';
import { useKeptLoad, useKeyedLoad } from '@/lib/useAsyncLoad';
import { useNow } from '@/lib/useNow';
import type { LayerData } from './types';

export interface Feed<V> {
  values: ReadonlyMap<number, V>;
  fetchedAt: Date | null;
}

const NONE = new Map<number, never>();

export function useLayerFeed<V>(load: () => Promise<Feed<V>>): LayerData<V> {
  const window = String(Math.floor(useNow() / STALE_AFTER.default));
  const { status, data, retry } = useKeptLoad(useKeyedLoad(window, load));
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
