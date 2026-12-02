import { renderHook, waitFor } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { useLayerFeed } from './useLayerFeed';

const load = () => Promise.resolve({ values: new Map([[1, 5]]), fetchedAt: null });

describe('useLayerFeed', () => {
  it('returns the same object across renders, or LayerFeed loops on it', async () => {
    const { result, rerender } = renderHook(() => useLayerFeed(load));
    const loading = result.current;
    rerender();
    expect(result.current).toBe(loading);
    await waitFor(() => expect(result.current.status).toBe('ready'));
    const ready = result.current;
    rerender();
    expect(result.current).toBe(ready);
  });
});
