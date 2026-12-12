import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, renderHook } from '@testing-library/react';
import { db } from '@/db';
import { FOCUS_REFRESH_MIN_GAP_MS } from '@/lib/minGap';
import { useActiveCharacter } from '@/stores/activeCharacter';

const getSyncAuth = vi.hoisted(() => vi.fn(() => ({ currentUser: null })));
vi.mock('@/sync/firebaseApp', () => ({ getSyncAuth, getSyncFirestore: () => ({}) }));
vi.mock('firebase/firestore/lite', () => ({}));
vi.mock('@/lib/tabLeader', () => ({
  joinTabElection: () => ({ isLeader: () => true, leave: () => {} }),
}));
vi.mock('../owner', () => ({ useActiveCorporationId: () => 99 }));

import { publishMoonsAttention, useMoonsAttentionPoll } from './moonsNavAttention';

afterEach(() => {
  vi.useRealTimers();
  Reflect.deleteProperty(document, 'visibilityState');
  useActiveCharacter.setState({ activeCharacterId: null });
});

describe('Moons nav attention on focus', () => {
  it('skips a focus that follows the last read too closely', async () => {
    await publishMoonsAttention(1, 99, { needsYou: 1, syncStopped: false });
    Object.defineProperty(document, 'visibilityState', {
      configurable: true,
      get: () => 'visible',
    });
    useActiveCharacter.setState({ activeCharacterId: 1, hydrated: true });
    vi.useFakeTimers({ toFake: ['Date', 'setInterval', 'clearInterval'] });
    const get = vi.spyOn(db.settings, 'get');
    renderHook(() => useMoonsAttentionPoll());
    expect(get).toHaveBeenCalledTimes(1);
    await vi.waitFor(() => expect(getSyncAuth).toHaveBeenCalled());
    get.mockClear();
    const focus = () => act(async () => void document.dispatchEvent(new Event('visibilitychange')));

    vi.advanceTimersByTime(FOCUS_REFRESH_MIN_GAP_MS / 2);
    await focus();
    expect(get).not.toHaveBeenCalled();

    vi.advanceTimersByTime(FOCUS_REFRESH_MIN_GAP_MS / 2);
    await focus();
    await focus();
    expect(get).toHaveBeenCalledTimes(1);
    get.mockRestore();
  });
});
