import { completeLogin } from '@/auth/session';
import type { CharacterRecord } from '@/db';
import { db } from '@/db';
import { backfillAccountWideData, scheduleSync } from '@/sync';
import { requestPersistenceOnce } from '@/lib/persistStorage';
import { captureEvent, identifyCharacter, logEvent } from '@/posthog';

export async function addCharacter(params: {
  code: string;
  state: string;
}): Promise<{ character: CharacterRecord; firstEver: boolean }> {
  const knownBefore = new Set(await db.characters.toCollection().primaryKeys());

  const character = await completeLogin(params);
  identifyCharacter(character);
  const firstEver = knownBefore.size === 0;
  captureEvent('character_added', {
    first_ever: firstEver,
    already_known: knownBefore.has(character.characterId),
    characters_on_device: knownBefore.size + (knownBefore.has(character.characterId) ? 0 : 1),
  });
  logEvent('info', 'eve sso login completed', {
    first_ever: firstEver,
    already_known: knownBefore.has(character.characterId),
  });
  if (firstEver) void requestPersistenceOnce().catch(() => undefined);
  if (knownBefore.has(character.characterId)) return { character, firstEver };

  try {
    if (await backfillAccountWideData(character.characterId)) {
      scheduleSync(character.characterId);
    }
  } catch {}
  return { character, firstEver };
}
