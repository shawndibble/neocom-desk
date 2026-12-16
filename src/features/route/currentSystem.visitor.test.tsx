import { beforeEach, describe, expect, it } from 'vitest';
import { act, renderHook, waitFor } from '@testing-library/react';
import { useActiveCharacter } from '@/stores/activeCharacter';
import { usePickedSystems, useCurrentSystem } from './currentSystem';

const JITA = 30000142;
const AMARR = 30002187;

describe('useCurrentSystem as a Visitor', () => {
  beforeEach(async () => {
    await usePickedSystems.getState().setValue({});
    useActiveCharacter.setState({ activeCharacterId: null, hydrated: true });
  });

  it('defaults to Jita with no Character, keeps a picked start, and clears it back to Jita', async () => {
    const { result } = renderHook(() => useCurrentSystem());
    await waitFor(() => expect(result.current.loaded).toBe(true));
    expect(result.current.systemId).toBe(JITA);

    act(() => result.current.pick(AMARR));
    await waitFor(() => expect(result.current.systemId).toBe(AMARR));
    expect(result.current.source).toBe('picked');

    act(() => result.current.clearPick());
    await waitFor(() => expect(result.current.systemId).toBe(JITA));
  });
});
