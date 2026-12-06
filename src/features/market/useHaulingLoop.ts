import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { CargoHold } from '@/engine/market/cargoHolds';
import { HOME, planLoop, type LegPlan, type LoopPlan } from '@/engine/market/haulingLoop';
import { planTrip, type TripPlan } from '@/engine/market/haulingPlan';
import type { RoutePreferenceKind } from '@/engine/route/jumpRoute';
import { loadCurrentSystemId } from '@/features/route/currentSystem';
import { jumpsBetween, loadJumpBasis } from '@/features/route/jumpBasis';
import { useKeyedLoad } from '@/lib/useAsyncLoad';
import { TRADE_HUBS, type TradeHub } from '@/market/hubs';
import { typeIdsInHaulingCategory } from './haulingCategories';
import { clearHaulingScanCache, type HaulMode, type HaulingScan } from './haulingData';
import { scanHaulingLane } from './haulingScanRun';
import { filterHaulingRows, toViewRows, type HaulingFilters } from './haulingView';
import type { HaulingFees } from './useHaulingScan';

export interface LoopLegPlan extends LegPlan {
  trip: TripPlan;
}

export interface HaulingLoopResult {
  loop: LoopPlan<LoopLegPlan> | null;
  hubOf: (id: string) => TradeHub | undefined;
  startSystemId: number | null;
  startHub: TradeHub | null;
  located: boolean;
  fetchedAt: number;
  preference: RoutePreferenceKind;
}

export type HaulingLoopState =
  | { status: 'idle' }
  | { status: 'loading'; done: number; total: number }
  | { status: 'error' }
  | ({ status: 'ready' } & HaulingLoopResult);

interface LoopScan {
  scans: Map<string, HaulingScan>;
  jumps: Map<string, number | null>;
  startSystemId: number | null;
  preference: RoutePreferenceKind;
}

interface HaulingLoopInput {
  hubs: readonly TradeHub[];
  characterId: number | null;
  categoryId: number;
  mode: HaulMode;
  filters: HaulingFilters;
  maxSpend: number | null;
  holds: readonly CargoHold[] | null;
  fees: HaulingFees;
  enabled: boolean;
}

const NO_OVERRIDES = new Map();
const laneKey = (from: string, to: string) => `${from}>${to}`;

export function useHaulingLoop(input: HaulingLoopInput): {
  state: HaulingLoopState;
  refresh: () => void;
} {
  const { hubs, characterId, categoryId, mode, filters, maxSpend, holds, fees, enabled } = input;
  const maxUnitPrice = filters.maxUnitPrice;
  const key = [hubs.map((h) => h.id).join(','), characterId, categoryId, mode, maxUnitPrice].join(
    '|'
  );
  const [progress, setProgress] = useState<{ key: string; done: number } | null>(null);
  const running = useRef<AbortController | null>(null);
  useEffect(() => () => running.current?.abort(), []);
  const lanes = useMemo(
    () => hubs.flatMap((from) => hubs.filter((to) => to !== from).map((to) => ({ from, to }))),
    [hubs]
  );

  const load = useCallback(async (): Promise<LoopScan> => {
    running.current?.abort();
    const controller = new AbortController();
    running.current = controller;
    const { signal } = controller;
    const [basis, startSystemId] = await Promise.all([
      loadJumpBasis(),
      characterId === null ? null : loadCurrentSystemId(characterId).catch(() => null),
    ]);
    const points = [
      ...new Set([...hubs.map((h) => h.systemId), startSystemId ?? hubs[0]!.systemId]),
    ];
    const pairs = points.flatMap((from) =>
      points.filter((to) => to !== from).map((to) => [from, to])
    );
    const counted = await Promise.all(
      pairs.map(([from, to]) =>
        jumpsBetween(from!, to!, basis)
          .then((result) => (result.kind === 'known' ? result.jumps : null))
          .catch(() => null)
      )
    );
    const jumps = new Map(
      pairs.map(([from, to], i) => [laneKey(String(from), String(to)), counted[i]!])
    );
    const scans = new Map<string, HaulingScan>();
    for (const lane of lanes) {
      const scan = await scanHaulingLane(
        {
          from: lane.from,
          to: lane.to,
          mode,
          scope: categoryId,
          maxUnitPrice,
          typeIds: (groups, marketTypes) =>
            typeIdsInHaulingCategory(categoryId, groups, marketTypes),
        },
        signal,
        (stage) => {
          if (stage.total > 0) setProgress({ key, done: scans.size + stage.done / stage.total });
        }
      );
      scans.set(laneKey(lane.from.id, lane.to.id), scan);
      setProgress({ key, done: scans.size });
    }
    return { scans, jumps, startSystemId, preference: basis.rules.preference };
  }, [characterId, hubs, lanes, mode, categoryId, maxUnitPrice, key]);

  const loaded = useKeyedLoad(enabled && hubs.length >= 2 ? key : null, load);
  const data = loaded.status === 'ready' ? loaded.data : null;

  const shownByLane = useMemo(() => {
    if (!data) return null;
    return new Map(
      [...data.scans].map(([lane, scan]) => [
        lane,
        filterHaulingRows(toViewRows(scan.rows, fees.at), filters).shown.map((r) => r.candidate),
      ])
    );
  }, [data, fees, filters]);

  const result = useMemo((): HaulingLoopResult | null => {
    if (!data || !shownByLane) return null;
    const hubOf = (id: string) => hubs.find((h) => h.id === id);
    const startHub =
      data.startSystemId === null
        ? hubs[0]!
        : (hubs.find((h) => h.systemId === data.startSystemId) ?? null);
    const systemOf = (id: string) =>
      id === HOME ? data.startSystemId : (hubOf(id)?.systemId ?? null);
    const planFees = fees.at(TRADE_HUBS[0]!);
    const loop = planLoop<LoopLegPlan>({
      hubs: hubs.map((h) => h.id),
      start: startHub?.id ?? HOME,
      budget: maxSpend,
      jumps: (from, to) =>
        data.jumps.get(laneKey(String(systemOf(from)), String(systemOf(to)))) ?? null,
      planLeg: (from, to, budgetLeft) => {
        const trip = planTrip({
          candidates: shownByLane.get(laneKey(from, to)) ?? [],
          holds,
          budgetIsk: budgetLeft,
          fees: planFees,
          overrides: NO_OVERRIDES,
        });
        return { profit: trip.totals.profit, cost: trip.totals.cost, trip };
      },
    });
    return {
      loop,
      hubOf,
      startSystemId: data.startSystemId ?? startHub?.systemId ?? null,
      startHub,
      located: data.startSystemId !== null,
      fetchedAt: Math.min(...[...data.scans.values()].map((scan) => scan.fetchedAt)),
      preference: data.preference,
    };
  }, [data, shownByLane, hubs, fees, maxSpend, holds]);

  const retry = loaded.retry;
  const refresh = useCallback(() => {
    clearHaulingScanCache();
    retry();
  }, [retry]);

  let state: HaulingLoopState;
  if (loaded.status === 'idle') state = { status: 'idle' };
  else if (loaded.status === 'failed') state = { status: 'error' };
  else if (result) state = { status: 'ready', ...result };
  else
    state = {
      status: 'loading',
      done: progress?.key === key ? progress.done : 0,
      total: lanes.length,
    };
  return { state, refresh };
}
