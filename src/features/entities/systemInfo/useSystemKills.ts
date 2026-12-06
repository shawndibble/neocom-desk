import { useCallback } from 'react';
import { summarizeSystemKills, type SystemKillsSummary } from '@/engine/route/systemKills';
import { KILLS_DAY_SECONDS, type ZkillFailureReason } from '@/lib/zkillboard';
import { useWindowedLoad, type AsyncLoad } from '@/lib/useAsyncLoad';
import { loadSystemRecentKills, RECENT_KILLS_TTL_MS } from '@/features/travel/routeKillsData';

export type SystemKillsRead =
  { ok: true; summary: SystemKillsSummary } | { ok: false; reason: ZkillFailureReason };

export type SystemKillsLoad = AsyncLoad<SystemKillsRead>;

export function useSystemKills(systemId: number): SystemKillsLoad {
  const load = useCallback(async (): Promise<SystemKillsRead> => {
    const now = Date.now();
    const result = await loadSystemRecentKills(systemId, now, KILLS_DAY_SECONDS);
    return result.ok
      ? { ok: true, summary: summarizeSystemKills(result.kills, now) }
      : { ok: false, reason: result.reason };
  }, [systemId]);
  return useWindowedLoad(`system-kills:${systemId}`, load, RECENT_KILLS_TTL_MS);
}
