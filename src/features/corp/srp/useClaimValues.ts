import { useCallback, useEffect, useRef } from 'react';
import { useKeyedLoad } from '@/lib/useAsyncLoad';
import type { SrpClaimValues } from '../srpTypes';
import type { Read } from './srpKillmailParts';

export function useClaimValues(
  killmailId: number,
  load: (killmailId: number) => Promise<SrpClaimValues>
): Read<SrpClaimValues> {
  const loadRef = useRef(load);
  useEffect(() => {
    loadRef.current = load;
  });
  const read = useKeyedLoad(
    String(killmailId),
    useCallback(() => loadRef.current(killmailId), [killmailId])
  );
  return read.status === 'ready' ? read.data : read.status === 'failed' ? 'failed' : 'loading';
}
