import { act, renderHook, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { useTypeNames } from './useTypeNames';

const loadTypeNames = vi.hoisted(() => vi.fn());
vi.mock('@/features/character/typeNames', () => ({ loadTypeNames }));

describe('useTypeNames', () => {
  it('loads once per id set when the caller passes a fresh array each render, even on failure', async () => {
    loadTypeNames.mockReset().mockRejectedValue(new Error('offline'));
    const { rerender } = renderHook(() => useTypeNames([3, 1, 3]));
    await waitFor(() => expect(loadTypeNames).toHaveBeenCalled());
    rerender();
    rerender();
    for (let i = 0; i < 5; i++) await act(() => Promise.resolve());
    expect(loadTypeNames).toHaveBeenCalledTimes(1);
    expect(loadTypeNames).toHaveBeenCalledWith([1, 3]);
  });
});
