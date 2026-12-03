import { act, render, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { StarMapModel } from '@/engine/starMap/model';
import { MINUTE_MS } from '@/lib/age';
import { StarMapContext, type StarMapApi } from '../starMapContext';
import type { OverlayFrame } from './types';

const JITA = 30000142;
const AMARR = 30002187;

const clock = vi.hoisted(() => ({ now: 0 }));
const readLocation = vi.hoisted(() => vi.fn());
const pilots = vi.hoisted(() => ({ ids: [1] }));

vi.mock('@/lib/ticker', () => ({ useTicker: () => clock.now }));
vi.mock('@/features/character/useCharacters', () => ({
  useCharacters: () => pilots.ids.map((characterId) => ({ characterId })),
}));
vi.mock('@/features/character/location', () => ({
  loadCharacterSolarSystemRead: readLocation,
}));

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
  readLocation.mockReset();
  pilots.ids = [1];
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

function mount() {
  const frames: (OverlayFrame | null)[] = [];
  const ui = () => (
    <StarMapContext.Provider value={api(frames)}>
      <CharactersOverlay />
    </StarMapContext.Provider>
  );
  const { rerender } = render(ui());
  return {
    labels: () => frames.at(-1)?.labelIds,
    advance: (ms: number) => {
      clock.now += ms;
      vi.setSystemTime(clock.now);
      rerender(ui());
    },
  };
}

async function settle() {
  await act(() => new Promise((resolve) => setTimeout(resolve, 0)));
}

describe('CharactersOverlay', () => {
  it('rereads the location every 30 s and moves the pilot', async () => {
    readLocation.mockResolvedValueOnce(at(JITA)).mockResolvedValueOnce(at(AMARR));
    const map = mount();
    await waitFor(() => expect(map.labels()).toEqual([JITA]));

    map.advance(MINUTE_MS / 2);
    await waitFor(() => expect(map.labels()).toEqual([AMARR]));
    expect(readLocation).toHaveBeenCalledTimes(2);
  });

  it('holds the last position for five minutes after a read falls back to the cache', async () => {
    readLocation.mockResolvedValueOnce(at(JITA, true)).mockResolvedValue(at(AMARR));
    const map = mount();
    await waitFor(() => expect(map.labels()).toEqual([JITA]));

    for (let step = 0; step < 9; step++) map.advance(MINUTE_MS / 2);
    await settle();
    expect(readLocation).toHaveBeenCalledTimes(1);
    expect(map.labels()).toEqual([JITA]);

    map.advance(MINUTE_MS / 2);
    await waitFor(() => expect(map.labels()).toEqual([AMARR]));
    expect(readLocation).toHaveBeenCalledTimes(2);
  });

  it('backs off when a read finds no location at all', async () => {
    readLocation.mockResolvedValue({ systemId: null, fetchedAt: null, fromCache: false });
    const map = mount();
    await settle();
    map.advance(MINUTE_MS / 2);
    await settle();
    expect(readLocation).toHaveBeenCalledTimes(1);
  });

  it('backs off only the Character whose read fell back', async () => {
    pilots.ids = [1, 2];
    readLocation.mockImplementation(async (characterId: number) =>
      characterId === 1 ? at(JITA, true) : at(AMARR)
    );
    const map = mount();
    await waitFor(() => expect(map.labels()).toEqual([JITA, AMARR]));

    readLocation.mockClear();
    map.advance(MINUTE_MS / 2);
    await waitFor(() => expect(readLocation).toHaveBeenCalledTimes(1));
    expect(readLocation).toHaveBeenCalledWith(2);
    expect(map.labels()).toEqual([JITA, AMARR]);
  });
});
