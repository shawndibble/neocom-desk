import { create } from 'zustand';

interface WaypointDestinationState {
  withDestination: ReadonlySet<number>;
  mark: (characterId: number) => void;
}

export const useWaypointDestination = create<WaypointDestinationState>((set) => ({
  withDestination: new Set(),
  mark: (characterId) =>
    set((state) =>
      state.withDestination.has(characterId)
        ? state
        : { withDestination: new Set(state.withDestination).add(characterId) }
    ),
}));

export function useHasDestination(characterId: number | null): boolean {
  return useWaypointDestination((s) => characterId !== null && s.withDestination.has(characterId));
}
