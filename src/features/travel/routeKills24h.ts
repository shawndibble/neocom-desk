import { mapWithConcurrencyLimit } from '@/lib/concurrency';
import { loadSolarSystemsById } from '@/sde/solarSystems';
import { KILLS_DAY_SECONDS } from '@/lib/zkillboard';
import { loadRegionRecentKills } from './routeKillsData';

const CONCURRENCY = 3;

export async function loadRouteKills24h(
  systemIds: readonly number[],
  now: number = Date.now()
): Promise<Map<number, number[] | null>> {
  const out = new Map<number, number[] | null>();
  const systems = await loadSolarSystemsById().catch(() => null);
  const byRegion = new Map<number, number[]>();
  for (const systemId of new Set(systemIds)) {
    const regionId = systems?.get(systemId)?.regionId;
    if (regionId === undefined) out.set(systemId, null);
    else byRegion.set(regionId, [...(byRegion.get(regionId) ?? []), systemId]);
  }
  await mapWithConcurrencyLimit([...byRegion], CONCURRENCY, async ([regionId, ids]) => {
    const result = await loadRegionRecentKills(regionId, now, KILLS_DAY_SECONDS);
    for (const id of ids) {
      out.set(id, result.ok ? (result.bySystem.get(id) ?? []).map((kill) => kill.time) : null);
    }
  });
  return out;
}
