import { create } from 'zustand';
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

function load(): MarkedAt {
  try {
    const parsed: unknown = JSON.parse(readLocal(STORAGE_KEY) ?? '{}');
    if (typeof parsed !== 'object' || parsed === null) return {};
    return Object.fromEntries(
      Object.entries(parsed).filter(
        (entry): entry is [string, number] => typeof entry[1] === 'number'
      )
    );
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
  const at = characterId === null ? undefined : markedAt[characterId];
  return at !== undefined && Date.now() - at < DESTINATION_TTL_MS;
}

export function useHasDestination(characterId: number | null): boolean {
  return useWaypointDestination((s) => hasDestination(s.markedAt, characterId));
}
