import { useCallback } from 'react';
import { useKeyedLoad } from '@/lib/useAsyncLoad';
import { loadWithCache, GLOBAL_CACHE_CHARACTER_ID } from '@/esi/cache';
import { R2_SNAPSHOT_ORIGIN, fetchJson } from '@/features/contractSearch/r2OfferSnapshot';
import {
  HAULING_THRESHOLDS,
  demandFromAggregate,
  type DemandAggregate,
} from '@/engine/market/haulingMarket';
import type { ItemSales } from '@/engine/market/appraisalSellGroups';
import { HOUR_MS, DAY_MS } from '@/lib/age';

const STALE_AFTER_MS = 12 * HOUR_MS;
const HISTORY_DAYS = HAULING_THRESHOLDS.historyDays;
export const MAX_DEMAND_AGE_MS = 4 * DAY_MS;

export interface HaulingDemand {
  asOf: string;
  lastSyncedAt: number;
  days: number;
  types: ReadonlyMap<number, DemandAggregate>;
}

export function soldPerDay(demand: HaulingDemand | null, typeId: number): number | null {
  if (demand === null) return null;
  return (demand.types.get(typeId)?.volume ?? 0) / demand.days;
}

export function itemSales(demand: HaulingDemand | null, typeId: number): ItemSales | null {
  if (demand === null) return null;
  const aggregate = demand.types.get(typeId);
  if (!aggregate) return { perDay: 0, daysWithTrades: 0, rarely: true };
  return {
    perDay: aggregate.volume / demand.days,
    daysWithTrades: aggregate.daysWithTrades,
    rarely: demandFromAggregate(aggregate).demand === 'rarely',
  };
}

function parseDemand(tuple: unknown): DemandAggregate | null {
  if (!Array.isArray(tuple) || tuple.length < 7) return null;
  const [volume, daysWithTrades, orderSum, price, date, highest, lowest] = tuple as unknown[];
  if (
    typeof volume !== 'number' ||
    typeof daysWithTrades !== 'number' ||
    typeof orderSum !== 'number' ||
    (price !== null && typeof price !== 'number') ||
    typeof date !== 'string' ||
    typeof highest !== 'number' ||
    typeof lowest !== 'number'
  ) {
    return null;
  }
  return {
    volume,
    daysWithTrades,
    orderSum,
    recentSalePrice: price,
    latestDay: { date, highest, lowest },
  };
}

export function parseHaulingDemand(raw: unknown): HaulingDemand | null {
  if (typeof raw !== 'object' || raw === null) return null;
  const { lastSyncedAt, asOf, days, types } = raw as Record<string, unknown>;
  if (typeof lastSyncedAt !== 'number' || !(lastSyncedAt > 0)) return null;
  if (typeof asOf !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(asOf)) return null;
  if (typeof types !== 'object' || types === null || Array.isArray(types)) return null;
  const byType = new Map<number, DemandAggregate>();
  for (const [typeId, tuple] of Object.entries(types)) {
    const id = Number(typeId);
    const aggregate = parseDemand(tuple);
    if (Number.isInteger(id) && aggregate) byType.set(id, aggregate);
  }
  const foldedDays =
    typeof days === 'number' && Number.isInteger(days) && days > 0 && days <= HISTORY_DAYS
      ? days
      : HISTORY_DAYS;
  return { asOf, lastSyncedAt, days: foldedDays, types: byType };
}

async function fetchDemand(regionId: number): Promise<HaulingDemand | null> {
  try {
    return parseHaulingDemand(
      await fetchJson(`${R2_SNAPSHOT_ORIGIN}/hauling-demand/${regionId}.json`)
    );
  } catch {
    return null;
  }
}

export async function loadHaulingDemand(regionId: number): Promise<HaulingDemand | null> {
  try {
    const cached = await loadWithCache(
      GLOBAL_CACHE_CHARACTER_ID,
      `haulingDemandR2:${regionId}`,
      () => fetchDemand(regionId),
      { staleAfterMs: STALE_AFTER_MS, allowStaleServe: true }
    );
    const demand = cached?.data ?? null;
    return demand && Date.now() - Date.parse(`${demand.asOf}T00:00:00Z`) <= MAX_DEMAND_AGE_MS
      ? demand
      : null;
  } catch {
    return null;
  }
}

export function useHaulingDemand(regionId: number | null): {
  demand: HaulingDemand | null;
  settled: boolean;
  failed: boolean;
  retry: () => void;
} {
  const load = useKeyedLoad(
    regionId === null ? null : String(regionId),
    useCallback(() => loadHaulingDemand(regionId!), [regionId])
  );
  return {
    demand: load.status === 'ready' ? load.data : null,
    settled: load.status === 'ready' || load.status === 'failed',
    failed: load.status === 'failed',
    retry: load.retry,
  };
}
