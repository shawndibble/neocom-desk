import { useCallback } from 'react';
import { fetchSystemStats, type SystemStats } from '@/lib/zkillboard';
import { useKeyedLoad, type AsyncLoad } from '@/lib/useAsyncLoad';
import type { ZkillRead } from './ZkillGate';

export function useSystemStats(systemId: number): AsyncLoad<ZkillRead<SystemStats>> {
  const load = useCallback(async (): Promise<ZkillRead<SystemStats>> => {
    const result = await fetchSystemStats(systemId);
    return result.ok ? { ok: true, value: result.stats } : result;
  }, [systemId]);
  return useKeyedLoad(String(systemId), load);
}
