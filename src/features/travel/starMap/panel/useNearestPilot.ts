import { useCallback } from 'react';
import { useCharacterNames } from '@/features/character/useCharacters';
import { useSharedJumpBasis } from '@/features/route/jumpBasis';
import { MINUTE_MS } from '@/lib/age';
import { idSetKey } from '@/lib/idSetKey';
import { useWindowedLoad } from '@/lib/useAsyncLoad';
import { loadNearestPilot, type NearestPilotLine } from './nearestPilotData';

export function useNearestPilot(systemId: number): NearestPilotLine | null {
  const names = useCharacterNames();
  const basis = useSharedJumpBasis();
  const idsKey = idSetKey(names.keys());
  const { rules, network } = basis;
  const loader = useCallback(
    () => loadNearestPilot(systemId, idsKey.split(',').map(Number), { rules, network }),
    [systemId, idsKey, rules, network]
  );
  const key = basis.hydrated && idsKey !== '' ? `${systemId}|${basis.key}|${idsKey}` : null;
  return useWindowedLoad(key, loader, MINUTE_MS).data ?? null;
}
