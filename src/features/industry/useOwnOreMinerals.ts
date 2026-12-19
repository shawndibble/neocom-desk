import { useCallback, useMemo } from 'react';
import type { BuildPlanRecord } from '@/db';
import { MINERAL_TYPE_IDS } from '@/engine/industry/oreBuyPlan';
import { DEFAULT_TRADE_HUB, getTradeHub } from '@/market/hubs';
import type { CorpOwnedStockState } from './corpOwnedStock';
import { useMineralSourcing } from './mineralSourcing/useMineralSourcing';
import type { MaterialTableRow } from './subBuildPlan';

const NOTHING_EXCLUDED: ReadonlySet<number> = new Set<number>();

export function oreMineralNeeds(
  rows: readonly Pick<MaterialTableRow, 'typeID' | 'quantity' | 'subBuilds'>[],
  mineralsOwned: (typeID: number) => number
): Record<number, number> {
  const needs: Record<number, number> = {};
  for (const row of rows) {
    if (!MINERAL_TYPE_IDS.has(row.typeID) || row.subBuilds.length > 0) continue;
    const left = row.quantity - mineralsOwned(row.typeID);
    if (left > 0) needs[row.typeID] = (needs[row.typeID] ?? 0) + left;
  }
  return needs;
}

export function useOwnOreMinerals(
  plan: Pick<BuildPlanRecord, 'countOwnedOre' | 'hubId' | 'includeCorpAssets' | 'ownedStockScope'>,
  rows: readonly MaterialTableRow[],
  mineralsOwned: (typeID: number) => number,
  corpOwnedStock: CorpOwnedStockState
): (typeID: number) => number {
  const enabled = plan.countOwnedOre === true;
  const needs = useMemo(
    () => (enabled ? oreMineralNeeds(rows, mineralsOwned) : {}),
    [enabled, rows, mineralsOwned]
  );
  const { sourcing } = useMineralSourcing({
    needs,
    hub: getTradeHub(plan.hubId) ?? DEFAULT_TRADE_HUB,
    ordering: 'cost',
    excluded: NOTHING_EXCLUDED,
    plan,
    corpOwnedStock,
    priced: false,
  });
  const fromOre = useMemo(
    () => new Map((enabled ? (sourcing?.coverage ?? []) : []).map((c) => [c.typeId, c.own])),
    [enabled, sourcing]
  );
  return useCallback((typeID: number) => fromOre.get(typeID) ?? 0, [fromOre]);
}
