import { beforeEach, describe, expect, it, vi } from 'vitest';
import { renderHook } from '@testing-library/react';
import { useActiveCharacter } from '@/stores/activeCharacter';
import { usePilotSuggestCharacterId } from './usePilotSuggestCharacterId';

const granted = vi.hoisted(() => vi.fn());
vi.mock('@/app/useGrantedScopes', () => ({ useEndpointsGranted: granted }));

describe('usePilotSuggestCharacterId', () => {
  beforeEach(() => {
    useActiveCharacter.setState({ activeCharacterId: 77, hydrated: true });
  });

  it('is the active character when its grant covers the pilot search', () => {
    granted.mockReturnValue(true);
    expect(renderHook(() => usePilotSuggestCharacterId()).result.current).toBe(77);
  });

  it.each([false, undefined])('is null while the search grant is %s', (answer) => {
    granted.mockReturnValue(answer);
    expect(renderHook(() => usePilotSuggestCharacterId()).result.current).toBeNull();
  });

  it('is null with no active character', () => {
    granted.mockReturnValue(true);
    useActiveCharacter.setState({ activeCharacterId: null });
    expect(renderHook(() => usePilotSuggestCharacterId()).result.current).toBeNull();
  });
});
