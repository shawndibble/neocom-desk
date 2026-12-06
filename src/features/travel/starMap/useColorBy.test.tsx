import { act, renderHook } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { useColorBy } from './useColorBy';

const ready = vi.hoisted(() => ({ values: new Map(), fetchedAt: null, status: 'ready' as const }));
vi.mock('./layers/useLayerFeed', () => ({ useLayerFeed: () => ready }));

describe('useColorBy', () => {
  it('hides legend keys on the shown layer and keeps it stable across renders', () => {
    const { result, rerender } = renderHook(() => useColorBy('sov'));
    expect(result.current.shownLayer).toBe(result.current.layer);
    act(() => result.current.legendFilter.onHiddenChange(new Set(['none'])));
    const hiddenLayer = result.current.shownLayer;
    expect(hiddenLayer).not.toBe(result.current.layer);
    expect(hiddenLayer.id).toBe('sov');
    rerender();
    expect(result.current.shownLayer).toBe(hiddenLayer);
  });

  it('forgets what was hidden when the layer changes', () => {
    const { result, rerender } = renderHook(({ id }) => useColorBy(id), {
      initialProps: { id: 'sov' },
    });
    act(() => result.current.legendFilter.onHiddenChange(new Set(['none'])));
    rerender({ id: 'security' });
    rerender({ id: 'sov' });
    expect(result.current.legendFilter.hidden.size).toBe(0);
  });
});
