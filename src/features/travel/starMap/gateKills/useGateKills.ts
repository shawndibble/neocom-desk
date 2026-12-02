import { useCallback, useState } from 'react';
import type { UniverseStargate } from '@/esi/endpoints';
import { isStargateId } from '@/esi/locationIds';
import type { RecentKill } from '@/engine/route/recentKills';
import { GATE_KILL_WINDOW_MS, gateKills, type GateKills } from '@/engine/starMap/gateKills';
import type { StarMapModel } from '@/engine/starMap/model';
import { mapWithConcurrencyLimit } from '@/lib/concurrency';
import { useKeyedLoad } from '@/lib/useAsyncLoad';
import { useNow } from '@/lib/useNow';
import { RECENT_KILLS_TTL_MS, loadRegionRecentKills, loadStargate } from '../../routeKillsData';

export type GateKillsBySystem = ReadonlyMap<number, readonly GateKills[] | null>;

const CONCURRENCY = 3;

export async function loadGateKills(
  systemIds: readonly number[],
  model: StarMapModel,
  now: number = Date.now()
): Promise<GateKillsBySystem> {
  const byRegion = new Map<number, number[]>();
  for (const id of systemIds) {
    const regionId = model.byId.get(id)?.regionId;
    if (regionId !== undefined) byRegion.set(regionId, [...(byRegion.get(regionId) ?? []), id]);
  }
  const recent = new Map<number, RecentKill[] | null>();
  await mapWithConcurrencyLimit([...byRegion], CONCURRENCY, async ([regionId, ids]) => {
    const result = await loadRegionRecentKills(regionId, now);
    for (const id of ids) {
      const kills = result.ok ? (result.bySystem.get(id) ?? []) : null;
      recent.set(id, kills?.filter((k) => now - k.time <= GATE_KILL_WINDOW_MS) ?? null);
    }
  });
  const gateIds = [...recent.values()].flatMap((kills) =>
    (kills ?? []).flatMap((k) =>
      k.locationId !== null && isStargateId(k.locationId) ? [k.locationId] : []
    )
  );
  const gates = new Map<number, UniverseStargate | null>();
  await mapWithConcurrencyLimit([...new Set(gateIds)], CONCURRENCY, async (id) => {
    gates.set(id, await loadStargate(id));
  });
  const out = new Map<number, readonly GateKills[] | null>();
  for (const [systemId, kills] of recent) {
    const needed = [...new Set((kills ?? []).map((k) => k.locationId))].filter(
      (id): id is number => id !== null && gates.has(id)
    );
    if (kills === null || needed.some((id) => gates.get(id) === null)) {
      out.set(systemId, null);
      continue;
    }
    const systemGates = needed.flatMap((id) => {
      const gate = gates.get(id);
      if (!gate || gate.system_id !== systemId) return [];
      const destinationId = gate.destination.system_id;
      const destinationName = model.byId.get(destinationId)?.name ?? gate.name;
      return [{ destinationId, destinationName, position: gate.position }];
    });
    out.set(systemId, gateKills(kills, systemGates, now));
  }
  return out;
}

export function useGateKills(
  systemIds: readonly number[],
  model: StarMapModel
): GateKillsBySystem | null | undefined {
  const ids = [...new Set(systemIds)].sort((a, b) => a - b).join(',');
  const refresh = Math.floor(useNow() / RECENT_KILLS_TTL_MS);
  const loader = useCallback(
    () => loadGateKills(ids === '' ? [] : ids.split(',').map(Number), model),
    [ids, model]
  );
  const loaded = useKeyedLoad(ids === '' ? null : `${ids}@${refresh}`, loader);
  const [last, setLast] = useState<{ ids: string; data: GateKillsBySystem } | null>(null);
  if (loaded.status === 'ready' && last?.data !== loaded.data) setLast({ ids, data: loaded.data });
  if (loaded.status === 'failed') return null;
  if (loaded.status === 'ready') return loaded.data;
  return last?.ids === ids ? last.data : undefined;
}
