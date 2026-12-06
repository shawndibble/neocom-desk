import { useCallback } from 'react';
import { summarizeSystemKills, type SystemKillsSummary } from '@/engine/route/systemKills';
import { DAY_MS } from '@/lib/age';
import type { ZkillFailureReason } from '@/lib/zkillboard';
import { useWindowedLoad } from '@/lib/useAsyncLoad';
import { loadSystemRecentKills, RECENT_KILLS_TTL_MS } from '@/features/travel/routeKillsData';

export type SystemKillsRead =
  { ok: true; summary: SystemKillsSummary } | { ok: false; reason: ZkillFailureReason };

export function useSystemKills(systemId: number) {
  const load = useCallback(async (): Promise<SystemKillsRead> => {
    const now = Date.now();
    const result = await loadSystemRecentKills(systemId, now, DAY_MS / 1000);
    return result.ok
      ? { ok: true, summary: summarizeSystemKills(result.kills, now) }
      : { ok: false, reason: result.reason };
  }, [systemId]);
  return useWindowedLoad(`system-kills:${systemId}`, load, RECENT_KILLS_TTL_MS);
}
