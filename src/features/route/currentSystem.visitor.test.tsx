import { beforeEach, describe, expect, it } from 'vitest';
import { act, renderHook, waitFor } from '@testing-library/react';
import { useActiveCharacter } from '@/stores/activeCharacter';
import { usePickedSystems, useCurrentSystem } from './currentSystem';

const JITA = 30000142;

describe('useCurrentSystem as a Visitor', () => {
  beforeEach(async () => {
    await usePickedSystems.getState().setValue({});
    useActiveCharacter.setState({ activeCharacterId: null, hydrated: true });
  });

  it('keeps a picked start with no Character, and clears it', async () => {
    const { result } = renderHook(() => useCurrentSystem());
    await waitFor(() => expect(result.current.loaded).toBe(true));
    expect(result.current.systemId).toBeNull();

    act(() => result.current.pick(JITA));
    await waitFor(() => expect(result.current.systemId).toBe(JITA));
    expect(result.current.source).toBe('picked');

    act(() => result.current.clearPick());
    await waitFor(() => expect(result.current.systemId).toBeNull());
  });
});
