import { useCallback, useMemo } from 'react';
import type { UniverseStargate } from '@/esi/endpoints';
import { isStargateId } from '@/esi/locationIds';
import type { RecentKill } from '@/engine/route/recentKills';
import {
  GATE_KILL_WINDOW_MS,
  gateKillInputs,
  gateKills,
  type GateKills,
  type Stargate,
} from '@/engine/starMap/gateKills';
import type { StarMapModel } from '@/engine/starMap/model';
import { mapWithConcurrencyLimit } from '@/lib/concurrency';
import { useWindowedLoad } from '@/lib/useAsyncLoad';
import { useNow } from '@/lib/useNow';
import { RECENT_KILLS_TTL_MS, loadRegionRecentKills, loadStargate } from '../../routeKillsData';

export type GateKillsBySystem = ReadonlyMap<number, readonly GateKills[] | null>;

const CONCURRENCY = 3;

export interface GateKillInputs {
  kills: readonly RecentKill[];
  gates: readonly Stargate[];
}

export type GateKillInputsBySystem = ReadonlyMap<number, GateKillInputs | null>;

export async function loadGateKillInputs(
  systemIds: readonly number[],
  model: StarMapModel,
  now: number = Date.now()
): Promise<GateKillInputsBySystem> {
  const byRegion = new Map<number, number[]>();
  for (const id of systemIds) {
    const regionId = model.byId.get(id)?.regionId;
    if (regionId === undefined) continue;
    const ids = byRegion.get(regionId);
    if (ids) ids.push(id);
    else byRegion.set(regionId, [id]);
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
  return gateKillInputs(recent, gates, (id) => model.byId.get(id)?.name);
}

export function gateKillsAt(inputs: GateKillInputsBySystem, now: number): GateKillsBySystem {
  return new Map(
    [...inputs].map(([id, input]) => [id, input && gateKills(input.kills, input.gates, now)])
  );
}

export function useGateKills(
  systemIds: readonly number[],
  model: StarMapModel
): GateKillsBySystem | null | undefined {
  const ids = [...new Set(systemIds)].sort((a, b) => a - b).join(',');
  const now = useNow();
  const loader = useCallback(
    () => loadGateKillInputs(ids === '' ? [] : ids.split(',').map(Number), model),
    [ids, model]
  );
  const loaded = useWindowedLoad(ids === '' ? null : ids, loader, RECENT_KILLS_TTL_MS);
  const inputs = loaded.data;
  const counted = useMemo(() => inputs && gateKillsAt(inputs, now), [inputs, now]);
  return loaded.status === 'failed' ? null : counted;
}
