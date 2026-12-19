import { loadWithCache, STALE_AFTER } from '@/esi/cache';
import { resolvePlace } from '@/features/places';
import { loadSystemName } from './systemSecurity';

function cacheKey(locationId: number): string {
  return `contract-location:${locationId}`;
}

export async function loadContractLocationName(
  characterId: number,
  locationId: number
): Promise<string | null> {
  const result = await loadWithCache(
    characterId,
    cacheKey(locationId),
    async () => {
      const place = await resolvePlace({ locationId, characterId }, undefined, {
        stationRule: 'snapshot',
        systemId: false,
      });
      return place.name;
    },
    { staleAfterMs: STALE_AFTER.static }
  );
  return result?.data ?? null;
}

export async function loadContractSystemName(
  characterId: number,
  locationId: number
): Promise<string | null> {
  const { systemId } = await resolvePlace({ locationId, characterId }, undefined, {
    stationRule: 'snapshot',
    name: false,
  });
  return systemId ? loadSystemName(systemId) : null;
}
