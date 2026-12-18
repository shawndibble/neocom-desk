import type { CargoHold } from '@/engine/market/cargoHolds';
import {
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
import type { RoutePreferenceKind } from '@/engine/route/jumpRoute';
import { TRADE_HUBS, type TradeHub } from '@/market/hubs';
import type { HaulingScan } from './haulingData';
import type { OwnListings } from './haulingOwnListings';
import {
  filterScanRows,
  withCandidateDemand,
  type HaulingFeesAt,
  type HaulingFilters,
  type HaulingViewRow,
} from './haulingView';

export const laneKey = (from: string, to: string) => `${from}>${to}`;

const nowLane = (lane: string) => `${lane}|now`;

export interface LoopScan {
  scans: Map<string, HaulingScan>;
  jumps: Map<string, number | null>;
  startSystemId: number | null;
  preference: RoutePreferenceKind;
}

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

export interface LockedLoop {
  key: string;
  path: readonly string[];
  skipped: SkippedHub[];
  legs: readonly (LegEdits | undefined)[];
}

export interface LoopAssembly {
  data: LoopScan;
  hubs: readonly TradeHub[];
  shownByLane: ReadonlyMap<string, readonly HaulingViewRow[]>;
  topUpReady: boolean;
  visitAll: boolean;
  feesAt: HaulingFeesAt;
  maxSpend: number | null;
  orderSlots: number | null;
  holds: readonly CargoHold[] | null;
}

export interface AssembledLoop {
  result: HaulingLoopResult;
  replanAlong: (
    path: readonly string[],
    kept: readonly (CarryLegPlan | null)[],
    edits: LockedLoop['legs']
  ) => LoopPlan<CarryLegPlan>;
}

export function shownRowsByLane(
  scans: ReadonlyMap<string, HaulingScan>,
  sellNowScans: ReadonlyMap<string, HaulingScan> | null,
  feesAt: HaulingFeesAt,
  listings: OwnListings | undefined,
  filters: HaulingFilters
): Map<string, HaulingViewRow[]> {
  const shown = (lanes: ReadonlyMap<string, HaulingScan>, keyOf: (lane: string) => string) =>
    [...lanes].map(([lane, scan]): [string, HaulingViewRow[]] => [
      keyOf(lane),
      filterScanRows(scan.rows, feesAt, listings, filters).shown,
    ]);
  return new Map([
    ...shown(scans, (lane) => lane),
    ...(sellNowScans ? shown(sellNowScans, nowLane) : []),
  ]);
}

export function assembleHaulingLoop({
  data,
  hubs,
  shownByLane,
  topUpReady,
  visitAll,
  feesAt,
  maxSpend,
  orderSlots,
  holds,
}: LoopAssembly): AssembledLoop {
  const hubOf = (id: string) => hubs.find((h) => h.id === id);
  const rowByLaneType = new Map(
    [...shownByLane].flatMap(([lane, rows]) => rows.map((row) => [`${lane}:${row.typeId}`, row]))
  );
  const startHub =
    data.startSystemId === null
      ? hubs[0]!
      : (hubs.find((h) => h.systemId === data.startSystemId) ?? null);
  const hubIds = hubs.map((h) => h.id);
  const jumps = (from: string, to: string) => data.jumps.get(laneKey(from, to)) ?? null;
  const carry: Omit<CarryInput, 'path' | 'budget' | 'orderSlots'> = {
    hubs: new Set(hubIds),
    lane: (from, to) => shownByLane.get(laneKey(from, to)) ?? [],
    ...(topUpReady && {
      topUp: (from, to) => shownByLane.get(nowLane(laneKey(from, to))) ?? [],
    }),
    jumps,
    holds,
    fees: feesAt(TRADE_HUBS[0]!),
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
  const replanAlong: AssembledLoop['replanAlong'] = (path, kept, edits) =>
    loopOf(path, jumps, planCarry({ ...carry, path, budget: maxSpend, orderSlots, edits, kept }));
  const rowOf = (line: CarryLine) => {
    const lane = laneKey(line.buyAt, line.sellAt);
    return withCandidateDemand(
      rowByLaneType.get(`${line.topUp ? nowLane(lane) : lane}:${line.typeId}`),
      line.candidate
    );
  };
  return {
    replanAlong,
    result: {
      loop,
      hubOf,
      startSystemId: data.startSystemId ?? startHub?.systemId ?? null,
      startHub,
      located: data.startSystemId !== null,
      rowOf,
      fetchedAt: Math.min(...[...data.scans.values()].map((scan) => scan.fetchedAt)),
      preference: data.preference,
    },
  };
}

export function lockHaulingLoop(
  { result, replanAlong }: AssembledLoop,
  locked: LockedLoop | null
): HaulingLoopResult {
  if (!locked || !result.loop) return result;
  const firstEdited = locked.legs.findIndex(Boolean);
  const samePath = loopPath(result.loop).join('>') === locked.path.join('>');
  const kept = samePath
    ? result.loop.legs
        .slice(0, firstEdited < 0 ? result.loop.legs.length : firstEdited)
        .map((leg) => leg.plan)
    : [];
  return {
    ...result,
    loop: { ...replanAlong(locked.path, kept, locked.legs), skipped: locked.skipped },
  };
}
