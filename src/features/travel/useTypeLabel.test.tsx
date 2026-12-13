import { beforeEach, describe, expect, it, vi } from 'vitest';
import { renderHook, waitFor } from '@testing-library/react';
import { resetResolvedTypeNames, resolveTypeNames } from '@/features/fittings/resolvedTypeNames';
import { useTypeLabel } from './useTypeLabel';

vi.mock('@/sde/loadSde', () => ({
  loadTypes: () => Promise.resolve({ 34: { name: 'Tritanium' } }),
}));
vi.mock('@/features/character/typeNames', () => ({
  loadTypeNames: () => Promise.resolve(new Map([[57028, 'Friable Volatile Ice']])),
}));

describe('useTypeLabel', () => {
  beforeEach(resetResolvedTypeNames);

  it('names a type the SDE lacks once it has been resolved', async () => {
    const { result } = renderHook(() => useTypeLabel());
    await waitFor(() => expect(result.current?.(34)).toBe('Tritanium'));
    expect(result.current?.(57028)).toBe('#57028');
    resolveTypeNames([57028]);
    await waitFor(() => expect(result.current?.(57028)).toBe('Friable Volatile Ice'));
  });
});
