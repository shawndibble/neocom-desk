import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { CargoHold } from '@/engine/market/cargoHolds';
import {
  editLines,
  planCarry,
  type CarryInput,
  type CarryLegPlan,
  type CarryLine,
  type LegEdits,
} from '@/engine/market/haulingCarry';
import {
  HOME,
  loopOf,
  loopPath,
  planLoop,
  type LoopPlan,
  type SkippedHub,
} from '@/engine/market/haulingLoop';
import type { TripOverride } from '@/engine/market/haulingPlan';
import type { RoutePreferenceKind } from '@/engine/route/jumpRoute';
import { loadCurrentSystemId } from '@/features/route/currentSystem';
import { jumpsBetween, loadJumpBasis } from '@/features/route/jumpBasis';
import { useKeyedLoad } from '@/lib/useAsyncLoad';
import { DAILY_JOB_HUBS, TRADE_HUBS, type TradeHub } from '@/market/hubs';
import { typeIdsInHaulingCategory } from './haulingCategories';
import { clearHaulingScanCache, type HaulMode, type HaulingScan } from './haulingData';
import { scanHaulingLane } from './haulingScanRun';
import {
  filterHaulingRows,
  toViewRows,
  withCandidateDemand,
  type HaulingFilters,
  type HaulingViewRow,
} from './haulingView';
import type { OwnListings } from './haulingOwnListings';
import type { HaulingFees } from './useHaulingScan';

export interface HaulingLoopResult {
  loop: LoopPlan<CarryLegPlan> | null;
  hubOf: (id: string) => TradeHub | undefined;
  startSystemId: number | null;
  startHub: TradeHub | null;
  located: boolean;
  rowOf: (line: CarryLine) => HaulingViewRow | undefined;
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

interface LockedLoop {
  key: string;
  path: readonly string[];
  skipped: SkippedHub[];
  legs: readonly (LegEdits | undefined)[];
}

const laneKey = (from: string, to: string) => `${from}>${to}`;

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

  const shownByLane = useMemo(() => {
    if (!data) return null;
    const shown = (scans: Map<string, HaulingScan>, suffix: string) =>
      [...scans].map(([lane, scan]): [string, HaulingViewRow[]] => [
        `${lane}${suffix}`,
        filterHaulingRows(toViewRows(scan.rows, fees.at, listings), filters).shown,
      ]);
    return new Map([
      ...shown(data.scans, ''),
      ...(sellNowScans ? shown(sellNowScans, '|now') : []),
    ]);
  }, [data, sellNowScans, fees, filters, listings]);
  const topUpReady = fillWanted && sellNowScans !== null;
  const lockKey = `${key}|${visitAll}`;
  const [lockedLoop, setLockedLoop] = useState<LockedLoop | null>(null);
  if (lockedLoop !== null && lockedLoop.key !== lockKey) setLockedLoop(null);
  const locked = lockedLoop?.key === lockKey ? lockedLoop : null;

  const planned = useMemo(() => {
    if (!data || !shownByLane) return null;
    const hubOf = (id: string) => hubs.find((h) => h.id === id);
    const rowByLaneType = new Map(
      [...shownByLane].flatMap(([lane, rows]) => rows.map((row) => [`${lane}:${row.typeId}`, row]))
    );
    const nowSuffix = (line: CarryLine) => (line.topUp ? '|now' : '');
    const startHub =
      data.startSystemId === null
        ? hubs[0]!
        : (hubs.find((h) => h.systemId === data.startSystemId) ?? null);
    const hubIds = hubs.map((h) => h.id);
    const jumps = (from: string, to: string) => data.jumps.get(laneKey(from, to)) ?? null;
    const carry: Omit<CarryInput, 'path' | 'budget' | 'orderSlots'> = {
      hubs: new Set(hubIds),
      lane: (from, to) => shownByLane.get(laneKey(from, to)) ?? [],
      ...(topUpReady && { topUp: (from, to) => shownByLane.get(`${laneKey(from, to)}|now`) ?? [] }),
      jumps,
      holds,
      fees: fees.at(TRADE_HUBS[0]!),
    };
    const loop = planLoop<CarryLegPlan>({
      hubs: hubIds,
      start: startHub?.id ?? HOME,
      budget: maxSpend,
      orderSlots,
      visitAll,
      jumps,
      planLeg: (from, to, budget, orderSlots) =>
        planCarry({ ...carry, path: [from, to], budget, orderSlots })[0]!,
      refine: (path) => planCarry({ ...carry, path, budget: maxSpend, orderSlots }),
    });
    const replanAlong = (
      path: readonly string[],
      kept: readonly (CarryLegPlan | null)[],
      edits: LockedLoop['legs']
    ) =>
      loopOf(path, jumps, planCarry({ ...carry, path, budget: maxSpend, orderSlots, edits, kept }));
    return {
      replanAlong,
      loop,
      hubOf,
      startSystemId: data.startSystemId ?? startHub?.systemId ?? null,
      startHub,
      located: data.startSystemId !== null,
      rowOf: (line: CarryLine) =>
        withCandidateDemand(
          rowByLaneType.get(`${laneKey(line.buyAt, line.sellAt)}${nowSuffix(line)}:${line.typeId}`),
          line.candidate
        ),
      fetchedAt: Math.min(...[...data.scans.values()].map((scan) => scan.fetchedAt)),
      preference: data.preference,
    };
  }, [data, shownByLane, topUpReady, visitAll, hubs, fees, maxSpend, orderSlots, holds]);

  const result = useMemo((): HaulingLoopResult | null => {
    if (!planned) return null;
    const { replanAlong, ...shown } = planned;
    if (!locked || !shown.loop) return shown;
    const firstEdited = locked.legs.findIndex(Boolean);
    const samePath = loopPath(shown.loop).join('>') === locked.path.join('>');
    const kept = samePath
      ? shown.loop.legs
          .slice(0, firstEdited < 0 ? shown.loop.legs.length : firstEdited)
          .map((leg) => leg.plan)
      : [];
    return {
      ...shown,
      loop: { ...replanAlong(locked.path, kept, locked.legs), skipped: locked.skipped },
    };
  }, [planned, locked]);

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
