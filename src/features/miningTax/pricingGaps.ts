import type { MiningTaxAssignmentRecord } from '@/db';
import type { TradeHub } from '@/market/hubs';
import type { DisplayRow } from './groupRows';

type HubId = TradeHub['id'];

export interface PricingGap {
  row: DisplayRow;
  unpriced: number[];
  unpricedAt: ReadonlyMap<HubId, ReadonlySet<number>>;
  sellFallback: number[];
}

export interface PricingGapLookups {
  hubIdOf: (assignment: MiningTaxAssignmentRecord | null) => HubId;
  pricesAt: (hubId: HubId, date: string) => ReadonlyMap<number, number>;
  sellFallbackAt: (hubId: HubId, date: string) => ReadonlySet<number>;
}

export function findPricingGaps(
  rows: readonly DisplayRow[],
  { hubIdOf, pricesAt, sellFallbackAt }: PricingGapLookups
): PricingGap[] {
  const gaps: PricingGap[] = [];
  for (const row of rows) {
    if (row.status === 'dismissed') continue;
    const unpriced = new Set<number>();
    const unpricedAt = new Map<HubId, Set<number>>();
    const sellFallback = new Set<number>();
    const members = [{ row: row.row, assignment: row.assignment }, ...(row.groupMembers ?? [])];
    for (const member of members) {
      const { date } = member.row.entry;
      const hubId = hubIdOf(member.assignment);
      const prices = pricesAt(hubId, date);
      const sellPriced = sellFallbackAt(hubId, date);
      const lines = member.assignment ? member.assignment.oreLines : member.row.unassignedOreLines;
      for (const { typeId } of lines) {
        if ((prices.get(typeId) ?? 0) <= 0) {
          unpriced.add(typeId);
          addTo(unpricedAt, hubId, typeId);
        } else if (sellPriced.has(typeId)) sellFallback.add(typeId);
      }
    }
    if (unpriced.size > 0 || sellFallback.size > 0) {
      gaps.push({ row, unpriced: [...unpriced], unpricedAt, sellFallback: [...sellFallback] });
    }
  }
  return gaps;
}

export function unpricedByHub(gaps: readonly PricingGap[]): Map<HubId, Set<number>> {
  const byHub = new Map<HubId, Set<number>>();
  for (const gap of gaps) {
    for (const [hubId, typeIds] of gap.unpricedAt) {
      for (const typeId of typeIds) addTo(byHub, hubId, typeId);
    }
  }
  return byHub;
}

function addTo(byHub: Map<HubId, Set<number>>, hubId: HubId, typeId: number): void {
  const typeIds = byHub.get(hubId);
  if (typeIds) typeIds.add(typeId);
  else byHub.set(hubId, new Set([typeId]));
}
