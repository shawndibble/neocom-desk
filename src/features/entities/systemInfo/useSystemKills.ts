import { useCallback } from 'react';
import { summarizeSystemKills, type SystemKillsSummary } from '@/engine/route/systemKills';
import { KILLS_DAY_SECONDS } from '@/lib/zkillboard';
import { useWindowedLoad, type AsyncLoad } from '@/lib/useAsyncLoad';
import { loadSystemRecentKills, RECENT_KILLS_TTL_MS } from '@/features/travel/routeKillsData';
import type { ZkillRead } from './ZkillGate';

export type SystemKillsLoad = AsyncLoad<ZkillRead<SystemKillsSummary>>;

export function useSystemKills(systemId: number): SystemKillsLoad {
  const load = useCallback(async (): Promise<ZkillRead<SystemKillsSummary>> => {
    const now = Date.now();
    const result = await loadSystemRecentKills(systemId, now, KILLS_DAY_SECONDS);
    return result.ok
      ? { ok: true, value: summarizeSystemKills(result.kills, now) }
      : { ok: false, reason: result.reason };
  }, [systemId]);
  return useWindowedLoad(`system-kills:${systemId}`, load, RECENT_KILLS_TTL_MS);
}
