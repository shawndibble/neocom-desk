import { useCallback, useMemo } from 'react';
import type { UniverseStargate } from '@/esi/endpoints';
import { isStargateId } from '@/esi/locationIds';
import type { RecentKill } from '@/engine/route/recentKills';
import {
  GATE_KILL_WINDOW_MS,
  gateKills,
  type GateKills,
  type Stargate,
} from '@/engine/starMap/gateKills';
import type { StarMapModel } from '@/engine/starMap/model';
import { mapWithConcurrencyLimit } from '@/lib/concurrency';
import { useKeptLoad, useKeyedLoad } from '@/lib/useAsyncLoad';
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
  const out = new Map<number, GateKillInputs | null>();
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
    out.set(systemId, { kills, gates: systemGates });
  }
  return out;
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
  const refresh = Math.floor(now / RECENT_KILLS_TTL_MS);
  const loader = useCallback(
    () => loadGateKillInputs(ids === '' ? [] : ids.split(',').map(Number), model),
    [ids, model]
  );
  const loaded = useKeptLoad(useKeyedLoad(ids === '' ? null : `${ids}@${refresh}`, loader), ids);
  const inputs = loaded.data;
  const counted = useMemo(() => inputs && gateKillsAt(inputs, now), [inputs, now]);
  return loaded.status === 'failed' ? null : counted;
}
