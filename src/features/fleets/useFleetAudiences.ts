import { useCallback } from 'react';
import { isSyncConfigured } from '@/app/syncStatus';
import { db } from '@/db';
import { isNpcCorporationId } from '@/esi/entityIds';
import type { FleetAudience } from '@/engine/fleets/types';
import { resolveAffiliations } from '@/features/character/affiliations';
import { resolveNames } from '@/features/character/names';
import { loadMyCommunitiesCached } from '@/features/communities/communityStore';
import { useKeyedLoad } from '@/lib/useAsyncLoad';

export interface FleetAudienceChoices {
  communities: readonly FleetAudience[];
  corp: FleetAudience | null;
  alliance: FleetAudience | null;
}

async function loadAudiences(characterId: number): Promise<FleetAudienceChoices> {
  const [character, affiliations, communities] = await Promise.all([
    db.characters.get(characterId),
    resolveAffiliations([characterId]).catch(() => undefined),
    isSyncConfigured() ? loadMyCommunitiesCached(characterId).catch(() => []) : [],
  ]);
  const affiliation = affiliations?.get(characterId);
  const corporationId = affiliation?.corporation_id ?? character?.corporationId;
  const corpId =
    corporationId === undefined || isNpcCorporationId(corporationId) ? null : corporationId;
  const allianceId = affiliation?.alliance_id ?? null;
  const names = await resolveNames(
    [corpId, allianceId].filter((id): id is number => id !== null)
  ).catch(() => new Map<number, string>());
  const named = (kind: 'corp' | 'alliance', id: number | null): FleetAudience | null =>
    id === null ? null : { kind, id: String(id), name: names.get(id) ?? `#${id}` };
  return {
    communities: communities.map(({ id, name }) => ({ kind: 'community', id, name })),
    corp: named('corp', corpId),
    alliance: named('alliance', allianceId),
  };
}

export function useFleetAudiences(characterId: number | null): FleetAudienceChoices | undefined {
  const load = useCallback(() => loadAudiences(characterId!), [characterId]);
  return useKeyedLoad(characterId === null ? null : String(characterId), load).data;
}
