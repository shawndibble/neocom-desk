import { renderHook, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { MINUTE_MS } from '@/lib/age';
import { useActiveCharacter } from '@/stores/activeCharacter';
import { useJumpStart } from './useJumpStart';
import '@/i18n';

const NOW = Date.parse('2026-12-03T12:00:00Z');
const FATIGUE = 'esi-characters.read_fatigue.v1';

const mocks = vi.hoisted(() => ({ scopes: vi.fn(), fatigue: vi.fn() }));
vi.mock('@/app/grantedScopes', () => ({ loadGrantedScopes: mocks.scopes }));
vi.mock('@/features/character/jumpTimers', () => ({ loadCharacterFatigue: mocks.fatigue }));

const at = (minutes: number) => new Date(NOW + minutes * MINUTE_MS).toISOString();

function read(readMinutesAgo: number, fetchFailed = false, lastJumpAgo = 2) {
  return {
    cached: {
      data: {
        jump_fatigue_expire_date: at(198),
        last_jump_date: at(-lastJumpAgo),
        last_update_date: at(-lastJumpAgo),
      },
      fetchedAt: new Date(NOW - readMinutesAgo * MINUTE_MS),
    },
    needsReauth: false,
    fetchFailed,
  };
}

describe('useJumpStart', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(NOW);
    mocks.scopes.mockReset().mockResolvedValue(new Set([FATIGUE]));
    mocks.fatigue.mockReset();
    useActiveCharacter.setState({ activeCharacterId: 7 });
    return () => vi.useRealTimers();
  });

  it('seeds from the active Character’s fatigue and names a running jump timer', async () => {
    mocks.fatigue.mockResolvedValue(read(5));
    const { result } = renderHook(() => useJumpStart(true));
    await waitFor(() => expect(result.current.start).not.toBeNull());
    expect(result.current.start).toEqual({ fatigueMinutes: 198, cooldownMinutes: 18 });
    expect(mocks.fatigue).toHaveBeenCalledWith(7);
    expect(result.current.note).toBe('Jump timer: 18m left.');
  });

  it('adds no note for a fresh read with no jump timer', async () => {
    mocks.fatigue.mockResolvedValue(read(5, false, 120));
    const { result } = renderHook(() => useJumpStart(true));
    await waitFor(() => expect(result.current.start).not.toBeNull());
    expect(result.current.start?.cooldownMinutes).toBe(0);
    expect(result.current.note).toBe('');
  });

  it('says an old or failed read may be out of date', async () => {
    mocks.fatigue.mockResolvedValue(read(45));
    const old = renderHook(() => useJumpStart(true));
    await waitFor(() => expect(old.result.current.start).not.toBeNull());
    expect(old.result.current.note).toBe(
      'Jump timer: 18m left. Fatigue read 45m ago, may be out of date.'
    );

    mocks.fatigue.mockResolvedValue(read(1, true));
    useActiveCharacter.setState({ activeCharacterId: 8 });
    const failed = renderHook(() => useJumpStart(true));
    await waitFor(() => expect(failed.result.current.start).not.toBeNull());
    expect(failed.result.current.note).toBe(
      'Jump timer: 18m left. Fatigue read 1m ago, may be out of date.'
    );
  });

  it('assumes no current fatigue without the permission or a Character', async () => {
    mocks.scopes.mockResolvedValue(new Set());
    const { result } = renderHook(() => useJumpStart(true));
    await waitFor(() => expect(mocks.scopes).toHaveBeenCalled());
    expect(result.current).toEqual({ start: null, note: 'Assumes no jump fatigue.' });
    expect(mocks.fatigue).not.toHaveBeenCalled();

    useActiveCharacter.setState({ activeCharacterId: null });
    expect(renderHook(() => useJumpStart(true)).result.current.start).toBeNull();
  });
});
