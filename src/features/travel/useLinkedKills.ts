import { useCallback, useMemo } from 'react';
import { linkedKills, routeJumpDistances, type LinkedKillGroup } from '@/engine/route/linkedKills';
import type { RecentKill } from '@/engine/route/recentKills';
import { mapWithConcurrencyLimit } from '@/lib/concurrency';
import { useWindowedLoad } from '@/lib/useAsyncLoad';
import { useNow } from '@/lib/useNow';
import { loadJumpGraph } from '@/sde/jumpGraph';
import { loadSolarSystemsById } from '@/sde/solarSystems';
import { RECENT_KILLS_TTL_MS, loadRegionRecentKills } from './routeKillsData';

const CONCURRENCY = 3;

export interface LinkedKillInputs {
  killsBySystem: ReadonlyMap<number, readonly RecentKill[]>;
  jumpsFromRoute: ReadonlyMap<number, number>;
}

export async function loadLinkedKillInputs(
  routeIds: readonly number[],
  now: number = Date.now()
): Promise<LinkedKillInputs> {
  const [systems, graph] = await Promise.all([loadSolarSystemsById(), loadJumpGraph()]);
  if (!systems || !graph) throw new Error('map data unavailable');
  const regions = new Set(routeIds.flatMap((id) => systems.get(id)?.regionId ?? []));
  const killsBySystem = new Map<number, readonly RecentKill[]>();
  await mapWithConcurrencyLimit([...regions], CONCURRENCY, async (regionId) => {
    const result = await loadRegionRecentKills(regionId, now);
    if (result.ok) for (const [id, kills] of result.bySystem) killsBySystem.set(id, kills);
  });
  return { killsBySystem, jumpsFromRoute: routeJumpDistances(graph, routeIds) };
}

export function useLinkedKills(routeIds: readonly number[]): readonly LinkedKillGroup[] {
  const ids = [...new Set(routeIds)].sort((a, b) => a - b).join(',');
  const now = useNow();
  const loader = useCallback(
    () => loadLinkedKillInputs(ids === '' ? [] : ids.split(',').map(Number)),
    [ids]
  );
  const inputs = useWindowedLoad(ids === '' ? null : ids, loader, RECENT_KILLS_TTL_MS).data;
  return useMemo(
    () => (inputs ? linkedKills(inputs.killsBySystem, inputs.jumpsFromRoute, now) : []),
    [inputs, now]
  );
}
