import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { CargoHold } from '@/engine/market/cargoHolds';
import { editLines, type CarryLine } from '@/engine/market/haulingCarry';
import { HOME, loopPath } from '@/engine/market/haulingLoop';
import type { TripOverride } from '@/engine/market/haulingPlan';
import { loadCurrentSystemId } from '@/features/route/currentSystem';
import { jumpsBetween, loadJumpBasis } from '@/features/route/jumpBasis';
import { useKeyedLoad } from '@/lib/useAsyncLoad';
import { DAILY_JOB_HUBS, type TradeHub } from '@/market/hubs';
import { typeIdsInHaulingCategory } from './haulingCategories';
import { clearHaulingScanCache, type HaulMode, type HaulingScan } from './haulingData';
import { scanHaulingLane } from './haulingScanRun';
import {
  assembleHaulingLoop,
  laneKey,
  lockHaulingLoop,
  shownRowsByLane,
  type HaulingLoopResult,
  type LockedLoop,
  type LoopScan,
} from './haulingLoopAssemble';
import type { HaulingFilters } from './haulingView';
import type { OwnListings } from './haulingOwnListings';
import type { HaulingFees } from './useHaulingScan';

export type HaulingLoopState =
  | { status: 'idle' }
  | { status: 'loading'; done: number; total: number }
  | { status: 'error' }
  | ({ status: 'ready' } & HaulingLoopResult);

interface HaulingLoopInput {
  listings?: OwnListings;
  hubIds: ReadonlySet<TradeHub['id']>;
  characterId: number | null;
  categoryId: number;
  mode: HaulMode;
  filters: HaulingFilters;
  maxSpend: number | null;
  orderSlots: number | null;
  holds: readonly CargoHold[] | null;
  fees: HaulingFees;
  sellNowFill: boolean;
  visitAll: boolean;
  enabled: boolean;
}

export type SellNowFill = 'off' | 'loading' | 'on' | 'failed';

export interface LoopEditing {
  locked: boolean;
  edit: (leg: number, lines: readonly CarryLine[], override: TripOverride | null) => void;
  replan: () => void;
}

interface LaneScanQuery {
  lanes: readonly { from: TradeHub; to: TradeHub }[];
  mode: HaulMode;
  categoryId: number;
  maxUnitPrice: number | null;
}

async function scanLanes(
  { lanes, mode, categoryId, maxUnitPrice }: LaneScanQuery,
  signal: AbortSignal,
  onProgress: (done: number) => void
): Promise<Map<string, HaulingScan>> {
  const scans = new Map<string, HaulingScan>();
  for (const lane of lanes) {
    const scan = await scanHaulingLane(
      {
        from: lane.from,
        to: lane.to,
        mode,
        scope: categoryId,
        maxUnitPrice,
        typeIds: (groups, marketTypes) => typeIdsInHaulingCategory(categoryId, groups, marketTypes),
      },
      signal,
      (stage) => {
        if (stage.total > 0) onProgress(scans.size + stage.done / stage.total);
      }
    );
    scans.set(laneKey(lane.from.id, lane.to.id), scan);
    onProgress(scans.size);
  }
  return scans;
}

export function useHaulingLoop(input: HaulingLoopInput): {
  state: HaulingLoopState;
  refresh: () => void;
  fill: { status: SellNowFill; retry: () => void };
  editing: LoopEditing;
} {
  const {
    hubIds,
    characterId,
    categoryId,
    mode,
    filters,
    maxSpend,
    orderSlots,
    holds,
    fees,
    sellNowFill,
    visitAll,
    enabled,
    listings,
  } = input;
  const maxUnitPrice = filters.maxUnitPrice;
  const hubsKey = DAILY_JOB_HUBS.filter((hub) => hubIds.has(hub.id))
    .map((hub) => hub.id)
    .join(',');
  const hubs = useMemo(
    () => DAILY_JOB_HUBS.filter((hub) => hubsKey.split(',').includes(hub.id)),
    [hubsKey]
  );
  const key = [hubsKey, characterId, categoryId, mode, maxUnitPrice].join('|');
  const [progress, setProgress] = useState<{ key: string; done: number } | null>(null);
  const running = useRef<AbortController | null>(null);
  const active = enabled && hubs.length >= 2;
  useEffect(() => {
    if (!active) running.current?.abort();
  }, [active]);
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
      ...hubs.map((hub) => ({ id: hub.id, systemId: hub.systemId })),
      ...(startSystemId === null ? [] : [{ id: HOME, systemId: startSystemId }]),
    ];
    const pairs = points.flatMap((from) =>
      points.filter((to) => to !== from).map((to) => [from, to])
    );
    const counted = await Promise.all(
      pairs.map(([from, to]) =>
        jumpsBetween(from!.systemId, to!.systemId, basis)
          .then((result) => (result.kind === 'known' ? result.jumps : null))
          .catch(() => null)
      )
    );
    const jumps = new Map(pairs.map(([from, to], i) => [laneKey(from!.id, to!.id), counted[i]!]));
    const scans = await scanLanes({ lanes, mode, categoryId, maxUnitPrice }, signal, (done) =>
      setProgress({ key, done })
    );
    return { scans, jumps, startSystemId, preference: basis.rules.preference };
  }, [characterId, hubs, lanes, mode, categoryId, maxUnitPrice, key]);

  const loaded = useKeyedLoad(active ? key : null, load);
  const data = loaded.status === 'ready' ? loaded.data : null;

  const fillWanted = active && sellNowFill && mode === 'list';
  const runningNow = useRef<AbortController | null>(null);
  useEffect(() => {
    if (!fillWanted) runningNow.current?.abort();
  }, [fillWanted]);
  useEffect(() => () => runningNow.current?.abort(), []);
  const loadSellNow = useCallback(async (): Promise<Map<string, HaulingScan>> => {
    runningNow.current?.abort();
    const controller = new AbortController();
    runningNow.current = controller;
    return scanLanes(
      { lanes, mode: 'instant', categoryId, maxUnitPrice },
      controller.signal,
      () => {}
    );
  }, [lanes, categoryId, maxUnitPrice]);
  const sellNowLoaded = useKeyedLoad(fillWanted && data ? `${key}|now` : null, loadSellNow);
  const sellNowScans = sellNowLoaded.status === 'ready' ? sellNowLoaded.data : null;

  const shownByLane = useMemo(
    () => (data ? shownRowsByLane(data.scans, sellNowScans, fees.at, listings, filters) : null),
    [data, sellNowScans, fees, filters, listings]
  );
  const topUpReady = fillWanted && sellNowScans !== null;
  const lockKey = `${key}|${visitAll}`;
  const [lockedLoop, setLockedLoop] = useState<LockedLoop | null>(null);
  if (lockedLoop !== null && lockedLoop.key !== lockKey) setLockedLoop(null);
  const locked = lockedLoop?.key === lockKey ? lockedLoop : null;

  const planned = useMemo(
    () =>
      data && shownByLane
        ? assembleHaulingLoop({
            data,
            hubs,
            shownByLane,
            topUpReady,
            visitAll,
            feesAt: fees.at,
            maxSpend,
            orderSlots,
            holds,
          })
        : null,
    [data, shownByLane, topUpReady, visitAll, hubs, fees, maxSpend, orderSlots, holds]
  );

  const result = useMemo(
    (): HaulingLoopResult | null => (planned ? lockHaulingLoop(planned, locked) : null),
    [planned, locked]
  );

  const shownLoop = result?.loop ?? null;
  const edit = useCallback(
    (leg: number, lines: readonly CarryLine[], override: TripOverride | null) => {
      if (!shownLoop) return;
      setLockedLoop((current) => {
        const base =
          current?.key === lockKey
            ? current
            : { key: lockKey, path: loopPath(shownLoop), skipped: shownLoop.skipped, legs: [] };
        const legs = [...base.legs];
        legs[leg] = editLines(legs[leg], lines, override);
        return { ...base, legs };
      });
    },
    [lockKey, shownLoop]
  );
  const replan = useCallback(() => setLockedLoop(null), []);

  const retry = loaded.retry;
  const retrySellNow = sellNowLoaded.retry;
  const refresh = useCallback(() => {
    clearHaulingScanCache();
    retry();
    retrySellNow();
  }, [retry, retrySellNow]);
  const fillStatus: SellNowFill = !fillWanted
    ? 'off'
    : sellNowLoaded.status === 'failed'
      ? 'failed'
      : topUpReady
        ? 'on'
        : 'loading';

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
  return {
    state,
    refresh,
    fill: { status: fillStatus, retry: retrySellNow },
    editing: { locked: locked !== null, edit, replan },
  };
}
