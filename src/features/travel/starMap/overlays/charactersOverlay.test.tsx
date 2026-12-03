import { act, render, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { StarMapModel } from '@/engine/starMap/model';
import { MINUTE_MS } from '@/lib/age';
import { StarMapContext, type StarMapApi } from '../starMapContext';
import type { OverlayFrame } from './types';

const JITA = 30000142;
const AMARR = 30002187;

const clock = vi.hoisted(() => ({ now: 0 }));
const read = vi.hoisted(() => vi.fn());

vi.mock('@/lib/ticker', () => ({ useTicker: () => clock.now }));
vi.mock('@/features/character/useCharacters', () => ({
  useCharacters: () => [{ characterId: 1 }],
}));
vi.mock('@/features/character/location', () => ({ loadCharacterSolarSystemRead: read }));

const { default: CharactersOverlay } = await import('./charactersOverlay');

function api(frames: (OverlayFrame | null)[]): StarMapApi {
  return {
    model: { byId: new Map() } as unknown as StarMapModel,
    selectedId: null,
    trip: null,
    overlays: [],
    select: () => {},
    flyTo: () => {},
    register: (frame: OverlayFrame | null) => {
      frames.push(frame);
      return () => frames.push(null);
    },
  } as unknown as StarMapApi;
}

function at(systemId: number, fromCache = false) {
  return { systemId, fetchedAt: new Date(clock.now), fromCache };
}

class StubImage {
  onerror: (() => void) | null = null;
  onload: (() => void) | null = null;
  set src(_: string) {
    queueMicrotask(() => this.onerror?.());
  }
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.stubGlobal('Image', StubImage);
  clock.now = 10 * MINUTE_MS;
  vi.setSystemTime(clock.now);
  read.mockReset();
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

function advance(ms: number, rerender: () => void) {
  clock.now += ms;
  vi.setSystemTime(clock.now);
  act(rerender);
}

describe('CharactersOverlay', () => {
  it('rereads the location every 30 s and moves the pilot', async () => {
    read.mockResolvedValueOnce(at(JITA)).mockResolvedValueOnce(at(AMARR));
    const frames: (OverlayFrame | null)[] = [];
    const ui = () => (
      <StarMapContext.Provider value={api(frames)}>
        <CharactersOverlay />
      </StarMapContext.Provider>
    );
    const { rerender } = render(ui());
    await waitFor(() => expect(frames.at(-1)?.labelIds).toEqual([JITA]));
    expect(read).toHaveBeenLastCalledWith(1, undefined);

    advance(MINUTE_MS / 2, () => rerender(ui()));
    await waitFor(() => expect(frames.at(-1)?.labelIds).toEqual([AMARR]));
  });

  it('backs off to the five-minute window after a read falls back to the cache', async () => {
    read.mockResolvedValueOnce(at(JITA, true)).mockResolvedValue(at(JITA));
    const frames: (OverlayFrame | null)[] = [];
    const ui = () => (
      <StarMapContext.Provider value={api(frames)}>
        <CharactersOverlay />
      </StarMapContext.Provider>
    );
    const { rerender } = render(ui());
    await waitFor(() => expect(frames.at(-1)?.labelIds).toEqual([JITA]));

    advance(MINUTE_MS / 2, () => rerender(ui()));
    await waitFor(() => expect(read).toHaveBeenCalledTimes(2));
    expect(read).toHaveBeenLastCalledWith(1, 5 * MINUTE_MS);
    expect(frames.at(-1)?.labelIds).toEqual([JITA]);

    advance(5 * MINUTE_MS, () => rerender(ui()));
    await waitFor(() => expect(read).toHaveBeenCalledTimes(3));
    expect(read).toHaveBeenLastCalledWith(1, undefined);
  });
});
