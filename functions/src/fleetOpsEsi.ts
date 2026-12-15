import { requireLiveRoles } from './actorAuth.js';
import { HttpsError } from 'firebase-functions/v2/https';
import { ROLES_SCOPE, type IdentityReader } from './corpTaxBookEsi.js';
import { ESI_BASE, esiGet } from './esiClient.js';
import { throwForEsi } from './esiThrow.js';
import type { FleetViewer, OfficerCheck } from './fleetOpsStore.js';
import { MINUTE_MS } from './timeConstants.js';

const OFFICER_CACHE_MS = 5 * MINUTE_MS;

export type NameLookup = (characterIds: readonly number[]) => Promise<Map<number, string>>;

export function esiCharacterNames(fetchImpl: typeof fetch = fetch): NameLookup {
  return async (characterIds) => {
    const { body } = throwForEsi(
      await esiGet(`${ESI_BASE}/universe/names/`, { body: [...new Set(characterIds)], fetchImpl })
    );
    const rows = Array.isArray(body) ? (body as Record<string, unknown>[]) : [];
    return new Map(
      rows.flatMap((row) =>
        row.category === 'character' && typeof row.id === 'number' && typeof row.name === 'string'
          ? [[row.id, row.name] as const]
          : []
      )
    );
  };
}

export function liveOfficerCheck(
  readIdentity: IdentityReader,
  now: () => number = Date.now
): OfficerCheck {
  const cache = new Map<string, { at: number; value: boolean }>();
  return async (viewer: FleetViewer, corporationId: number) => {
    const { accessToken, claims } = viewer;
    if (!accessToken || !claims?.scopes.includes(ROLES_SCOPE)) return false;
    const key = `${viewer.uid}:${viewer.ownerHash}:${corporationId}`;
    const hit = cache.get(key);
    if (hit && now() - hit.at < OFFICER_CACHE_MS) return hit.value;
    let value = false;
    try {
      await requireLiveRoles(
        { readIdentity },
        { characterId: viewer.characterId, claims, accessToken },
        { corporationId, need: 'canView', denied: { message: 'Not an officer', reason: 'role' } }
      );
      value = true;
    } catch (error) {
      if (!(error instanceof HttpsError) || error.code !== 'permission-denied') return false;
    }
    cache.set(key, { at: now(), value });
    return value;
  };
}
