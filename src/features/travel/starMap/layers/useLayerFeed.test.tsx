import { renderHook, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { STALE_AFTER } from '@/esi/cache';
import type { Feed, MapLayer } from './types';
import { useLayerFeed } from './useLayerFeed';

const clock = vi.hoisted(() => ({ now: Date.parse('2026-12-01T12:00:00Z') }));
vi.mock('@/lib/ticker', () => ({ useTicker: () => clock.now }));

const layerOf = (load: () => Promise<Feed<number>>) => ({ id: 'counts', load }) as MapLayer;
const steady = layerOf(() => Promise.resolve({ values: new Map([[1, 5]]), fetchedAt: null }));

describe('useLayerFeed', () => {
  it('returns the same object across renders, or the map re-prepares the layer every render', async () => {
    const { result, rerender } = renderHook(() => useLayerFeed(steady));
    const loading = result.current;
    rerender();
    expect(result.current).toBe(loading);
    await waitFor(() => expect(result.current.status).toBe('ready'));
    const ready = result.current;
    rerender();
    expect(result.current).toBe(ready);
  });

  it('reloads once the cache window has passed, keeping the last values while it does', async () => {
    let finish: (v: { values: Map<number, number>; fetchedAt: null }) => void = () => {};
    const counts = vi
      .fn()
      .mockResolvedValueOnce({ values: new Map([[1, 5]]), fetchedAt: null })
      .mockImplementationOnce(() => new Promise((resolve) => (finish = resolve)));
    const layer = layerOf(counts);
    const { result, rerender } = renderHook(() => useLayerFeed(layer));
    await waitFor(() => expect(result.current.values.get(1)).toBe(5));

    clock.now += STALE_AFTER.default;
    rerender();
    await waitFor(() => expect(counts).toHaveBeenCalledTimes(2));
    expect(result.current.status).toBe('ready');
    expect(result.current.values.get(1)).toBe(5);

    finish({ values: new Map([[1, 9]]), fetchedAt: null });
    await waitFor(() => expect(result.current.values.get(1)).toBe(9));
  });

  it("drops one layer's values while the next layer loads", async () => {
    const pending = layerOf(() => new Promise(() => {}));
    const { result, rerender } = renderHook(({ layer }) => useLayerFeed(layer), {
      initialProps: { layer: steady },
    });
    await waitFor(() => expect(result.current.status).toBe('ready'));
    rerender({ layer: { ...pending, id: 'other' } });
    expect(result.current.status).toBe('loading');
    expect(result.current.values.size).toBe(0);
  });
});
