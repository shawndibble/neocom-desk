import { create } from 'zustand';
import { registerTestReset } from '@/lib/testResets';
import { useActiveCharacter } from '@/stores/activeCharacter';

const useVettingDecidedStore = create<{ characterIds: ReadonlySet<number> }>(() => ({
  characterIds: new Set(),
}));

registerTestReset(() => useVettingDecidedStore.setState({ characterIds: new Set() }));

export function setVettingHasDecided(characterId: number, hasDecided: boolean): void {
  const { characterIds } = useVettingDecidedStore.getState();
  if (characterIds.has(characterId) === hasDecided) return;
  const next = new Set(characterIds);
  if (hasDecided) next.add(characterId);
  else next.delete(characterId);
  useVettingDecidedStore.setState({ characterIds: next });
}

export function useVettingHasDecided(): boolean {
  const activeId = useActiveCharacter((state) => state.activeCharacterId);
  return useVettingDecidedStore((state) => activeId !== null && state.characterIds.has(activeId));
}
