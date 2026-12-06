import { create } from 'zustand';
import { isRecord } from '@/engine/guards';
import { HOUR_MS } from '@/lib/age';
import { readLocal, writeLocal } from '@/lib/safeLocalStorage';

const STORAGE_KEY = 'waypointDestinations';
export const DESTINATION_TTL_MS = 6 * HOUR_MS;

type MarkedAt = Readonly<Record<number, number>>;

interface WaypointDestinationState {
  markedAt: MarkedAt;
  mark: (characterId: number) => void;
  clear: (characterId: number) => void;
}

function isFresh(at: unknown, now: number): at is number {
  return (
    typeof at === 'number' && Number.isFinite(at) && at <= now && now - at < DESTINATION_TTL_MS
  );
}

function load(): MarkedAt {
  try {
    const parsed: unknown = JSON.parse(readLocal(STORAGE_KEY) ?? '{}');
    if (!isRecord(parsed)) return {};
    const now = Date.now();
    const entries: [string, number][] = [];
    for (const [id, at] of Object.entries(parsed)) {
      if (isFresh(at, now)) entries.push([id, at]);
    }
    return Object.fromEntries(entries);
  } catch {
    return {};
  }
}

function save(markedAt: MarkedAt): MarkedAt {
  writeLocal(STORAGE_KEY, JSON.stringify(markedAt));
  return markedAt;
}

export const useWaypointDestination = create<WaypointDestinationState>((set) => ({
  markedAt: load(),
  mark: (characterId) =>
    set((state) => ({ markedAt: save({ ...state.markedAt, [characterId]: Date.now() }) })),
  clear: (characterId) =>
    set((state) => {
      if (!(characterId in state.markedAt)) return state;
      const next = { ...state.markedAt };
      delete next[characterId];
      return { markedAt: save(next) };
    }),
}));

export function hasDestination(markedAt: MarkedAt, characterId: number | null): boolean {
  return isFresh(characterId === null ? undefined : markedAt[characterId], Date.now());
}

export function useHasDestination(characterId: number | null): boolean {
  return useWaypointDestination((s) => hasDestination(s.markedAt, characterId));
}

if (typeof window !== 'undefined') {
  window.addEventListener('storage', (event) => {
    if (event.key === STORAGE_KEY || event.key === null) {
      useWaypointDestination.setState({ markedAt: load() });
    }
  });
}
