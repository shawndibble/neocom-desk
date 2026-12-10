import { getCharacterFittings, type CharacterFitting } from '@/esi/endpoints';
import {
  conditionalFetch,
  loadWithCacheStatus,
  readCachedEntries,
  writeCached,
  type StatusResult,
} from '@/esi/cache';

const KEY = 'fittings:inGame';

export function loadInGameFittings(characterId: number): Promise<StatusResult<CharacterFitting[]>> {
  const { fetchLive, conditional } = conditionalFetch((options) =>
    getCharacterFittings(characterId, options)
  );
  return loadWithCacheStatus(characterId, KEY, fetchLive, { conditional });
}

export async function patchCachedInGameFittings(
  characterId: number,
  added: CharacterFitting,
  removedFittingId: number | undefined
): Promise<void> {
  try {
    const row = (await readCachedEntries<CharacterFitting[]>(characterId, [KEY])).get(KEY);
    if (!row) return;
    const kept = row.value.filter((fitting) => fitting.fitting_id !== removedFittingId);
    await writeCached(characterId, KEY, [...kept, added], row.fetchedAt);
  } catch {}
}
