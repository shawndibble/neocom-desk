import { loadCharacterSolarSystemId } from '@/features/character/location';
import type { CharacterSystems } from './workThrough';

export function idsOfKey(key: string): number[] {
  return key === '' ? [] : key.split(',').map(Number);
}

export async function loadCharacterSystems(
  characterIds: readonly number[]
): Promise<CharacterSystems> {
  const systems = await Promise.all(
    characterIds.map((id) => loadCharacterSolarSystemId(id).catch(() => null))
  );
  return new Map(characterIds.map((id, i) => [id, systems[i] ?? null]));
}
