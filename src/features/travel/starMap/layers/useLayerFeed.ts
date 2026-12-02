import { useMemo } from 'react';
import { STALE_AFTER } from '@/esi/cache';
import { useWindowedLoad } from '@/lib/useAsyncLoad';
import type { LayerData, MapLayer } from './types';

const NONE = new Map<number, never>();

export function useLayerFeed(layer: MapLayer): LayerData<unknown> {
  const { status, data, retry } = useWindowedLoad(layer.id, layer.load, STALE_AFTER.default);
  return useMemo<LayerData<unknown>>(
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
