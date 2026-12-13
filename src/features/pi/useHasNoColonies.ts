import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '@/db';
import { readCachedRows } from '@/esi/cache';
import type { CharacterPlanet } from '@/esi/endpoints';
import { useActiveCharacter } from '@/stores/activeCharacter';
import { KEYS } from './data';

export function useHasNoColonies(): boolean {
  const activeId = useActiveCharacter((state) => state.activeCharacterId);
  return useLiveQuery(
    async () => {
      if (activeId === null) return false;
      const ids = (await db.characters.toArray()).map((character) => character.characterId);
      const lists = await readCachedRows<CharacterPlanet[]>(
        [...new Set([activeId, ...ids])],
        KEYS.planets
      );
      return lists.has(activeId) && [...lists.values()].every((list) => list.data.length === 0);
    },
    [activeId],
    false
  );
}
