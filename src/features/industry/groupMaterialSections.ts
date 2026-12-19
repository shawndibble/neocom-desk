import { madeMaterialSection, type MaterialSection } from '@/engine/industry/groupSummary';
import type { MadeMaterialKind } from '@/engine/industry/groupSummary';
import type { MaterialCostLine } from '@/engine/industry/types';
import type { BuyMaterialRow } from './useGroupBuyRows';

export type MaterialFilter = 'all' | 'short' | 'unpriced' | 'shared';

export interface ShoppingRow extends BuyMaterialRow {
  section: MaterialSection;
  usedBy: number;
  cost: number | null;
}

export function shoppingRows(
  rows: readonly BuyMaterialRow[],
  kindOf: (typeID: number) => MadeMaterialKind | null,
  usedBy: (typeID: number) => number,
  marketLines: readonly MaterialCostLine[]
): ShoppingRow[] {
  const market = new Map(marketLines.map((line) => [line.typeID, line]));
  return rows.map((row) => {
    const { lineCost, remainingQuantity, unpriced } = market.get(row.typeID) ?? row;
    return {
      ...row,
      unpriced,
      section: madeMaterialSection(row, kindOf(row.typeID)),
      usedBy: usedBy(row.typeID),
      cost:
        row.buyToShow === 0 || remainingQuantity <= 0
          ? 0
          : unpriced
            ? null
            : (lineCost * row.buyToShow) / remainingQuantity,
    };
  });
}

export function matchesMaterialFilter(row: ShoppingRow, filter: MaterialFilter): boolean {
  if (filter === 'short') return row.buyToShow > 0;
  if (filter === 'unpriced') return row.unpriced && row.buyToShow > 0;
  if (filter === 'shared') return row.usedBy > 1;
  return true;
}
