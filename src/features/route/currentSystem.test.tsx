import { describe, it, expect, beforeEach } from 'vitest';
import { act, renderHook, waitFor } from '@testing-library/react';
import { db } from '@/db';
import { useActiveCharacter } from '@/stores/activeCharacter';
import { useCurrentSystem, usePickedSystems } from './currentSystem';

const JITA = 30000142;
const AMARR = 30002187;

beforeEach(async () => {
  await db.settings.clear();
  usePickedSystems.setState({ value: {}, hydrated: false });
  useActiveCharacter.setState({ activeCharacterId: null, hydrated: true });
});

describe('useCurrentSystem with no Character', () => {
  it('starts at Jita, picks a system and goes back to Jita on clear', async () => {
    const { result } = renderHook(() => useCurrentSystem());
    await waitFor(() => expect(result.current.loaded).toBe(true));
    expect(result.current).toMatchObject({ systemId: JITA, visitor: true, source: null });

    await act(async () => result.current.pick(AMARR));
    await waitFor(() => expect(result.current.systemId).toBe(AMARR));

    await act(async () => result.current.clearPick());
    await waitFor(() => expect(result.current.systemId).toBe(JITA));
  });
});
