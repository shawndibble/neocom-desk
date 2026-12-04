import { loadCharacterSolarSystemRead } from '@/features/character/location';
import { MINUTE_MS } from '@/lib/age';

export const LOCATION_BACKOFF_MS = 5 * MINUTE_MS;

export interface LiveLocation {
  systemId: number | null;
  cachedAt: number | null;
}

interface Hold {
  until: number;
  location: LiveLocation;
}

export type LocationHolds = Map<number, Hold>;

export async function liveLocation(
  characterId: number,
  holds: LocationHolds
): Promise<LiveLocation> {
  const hold = holds.get(characterId);
  if (hold && Date.now() < hold.until) return hold.location;
  const read = await loadCharacterSolarSystemRead(characterId).catch(() => null);
  const systemId = read?.systemId ?? null;
  const location: LiveLocation = {
    systemId,
    cachedAt: read?.fromCache && read.fetchedAt ? read.fetchedAt.getTime() : null,
  };
  if (read?.fromCache !== false || systemId === null) {
    holds.set(characterId, { until: Date.now() + LOCATION_BACKOFF_MS, location });
  }
  return location;
}

export async function liveSystemId(
  characterId: number,
  holds: LocationHolds
): Promise<number | null> {
  return (await liveLocation(characterId, holds)).systemId;
}
