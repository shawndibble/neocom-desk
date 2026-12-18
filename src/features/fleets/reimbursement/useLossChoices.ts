import { useCallback } from 'react';
import { useCharacterLacksEndpoints } from '@/app/useGrantedScopes';
import { lossChoices } from '@/engine/fleets/lossChoices';
import type { FleetOp } from '@/engine/fleets/types';
import { loadLostLosses } from '@/features/corp/srp/lostLosses';
import { MINUTE_MS } from '@/lib/age';
import { useTicker } from '@/lib/ticker';
import { useKeyedLoad } from '@/lib/useAsyncLoad';

const KILLMAIL_ENDPOINTS = ['getCharacterKillmailsRecent'] as const;

export function useLossChoices(op: FleetOp, characterId: number) {
  const lacksScope = useCharacterLacksEndpoints(characterId, KILLMAIL_ENDPOINTS);
  const load = useKeyedLoad(
    lacksScope ? null : String(characterId),
    useCallback(() => loadLostLosses(characterId), [characterId])
  );
  const now = useTicker(MINUTE_MS);
  const claimed = (op.claims ?? []).map((claim) => claim.killmailId);
  const choices =
    load.status === 'ready'
      ? lossChoices(load.data, { startedAt: op.startedAt, endedAt: op.endedAt, now }, claimed)
      : [];
  return { choices, loading: load.status === 'loading', lacksScope };
}
