import { act, renderHook, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { BlueprintCatalog } from '@/features/industry/blueprintCatalog';

const loadBlueprintCatalog = vi.fn();
vi.mock('@/features/industry/blueprintCatalog', () => ({
  loadBlueprintCatalog: () => loadBlueprintCatalog(),
}));
vi.mock('./useQuickbar', () => ({
  useQuickbar: () => ({ available: false, items: [], add: vi.fn() }),
}));

vi.mock('@/sde/loadSde', () => ({
  loadTypes: vi.fn(async () => ({ '3405': { groupID: 1028 }, '34': { groupID: 18 } })),
  loadGroupCategories: vi.fn(async () => ({ '1028': 16, '18': 4 })),
}));

import { useSkillDetailModalStore } from '@/stores/skillDetailModal';
import { usePageItemActions } from './usePageItemActions';

beforeEach(() => loadBlueprintCatalog.mockReset());

describe('usePageItemActions requestBlueprints', () => {
  it('asks again after a failed load instead of staying on "No blueprint options"', async () => {
    const catalog = { byBlueprintTypeID: new Map() } as unknown as BlueprintCatalog;
    loadBlueprintCatalog.mockRejectedValueOnce(new Error('offline')).mockResolvedValueOnce(catalog);
    const { result } = renderHook(() =>
      usePageItemActions({ activeCharacterId: 1, lazyBlueprints: true })
    );

    act(() => result.current.actions.requestBlueprints());
    await waitFor(() => expect(loadBlueprintCatalog).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(loadBlueprintCatalog.mock.settledResults[0]?.type).toBe('rejected'));
    act(() => result.current.actions.requestBlueprints());

    await waitFor(() => expect(result.current.actions.blueprints).toBe(catalog));
    expect(loadBlueprintCatalog).toHaveBeenCalledTimes(2);
  });

  it('does not reload once the catalog loaded', async () => {
    const catalog = { byBlueprintTypeID: new Map() } as unknown as BlueprintCatalog;
    loadBlueprintCatalog.mockResolvedValue(catalog);
    const { result } = renderHook(() =>
      usePageItemActions({ activeCharacterId: 1, lazyBlueprints: true })
    );
    act(() => result.current.actions.requestBlueprints());
    await waitFor(() => expect(result.current.actions.blueprints).toBe(catalog));
    act(() => result.current.actions.requestBlueprints());
    expect(loadBlueprintCatalog).toHaveBeenCalledTimes(1);
  });
});

describe('usePageItemActions showInfo', () => {
  beforeEach(() => useSkillDetailModalStore.setState({ request: null, staged: null }));

  it('opens the skill modal for a skill on a page that shows its own item info', async () => {
    const { result } = renderHook(() =>
      usePageItemActions({ activeCharacterId: 1, localInfo: true })
    );
    act(() => result.current.actions.showInfo(3405, 'Advanced Infomorph Psychology'));
    await waitFor(() =>
      expect(useSkillDetailModalStore.getState().request).toEqual({
        typeID: 3405,
        planEntries: undefined,
      })
    );
    expect(result.current.shown).toBeNull();
  });

  it('shows the item locally for a non-skill', async () => {
    const { result } = renderHook(() =>
      usePageItemActions({ activeCharacterId: 1, localInfo: true })
    );
    act(() => result.current.actions.showInfo(34, 'Tritanium'));
    await waitFor(() =>
      expect(result.current.shown).toEqual({ typeId: 34, itemName: 'Tritanium', itemId: undefined })
    );
    expect(useSkillDetailModalStore.getState().request).toBeNull();
  });
});
