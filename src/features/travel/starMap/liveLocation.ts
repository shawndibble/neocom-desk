import { loadCharacterSolarSystemRead } from '@/features/character/location';
import { MINUTE_MS } from '@/lib/age';

export const LOCATION_BACKOFF_MS = 5 * MINUTE_MS;

interface Hold {
  until: number;
  systemId: number | null;
}

export type LocationHolds = Map<number, Hold>;

export async function liveSystemId(
  characterId: number,
  holds: LocationHolds
): Promise<number | null> {
  const hold = holds.get(characterId);
  if (hold && Date.now() < hold.until) return hold.systemId;
  const location = await loadCharacterSolarSystemRead(characterId).catch(() => null);
  const systemId = location?.systemId ?? null;
  if (location?.fromCache !== false || systemId === null) {
    holds.set(characterId, { until: Date.now() + LOCATION_BACKOFF_MS, systemId });
  }
  return systemId;
}
