import { madeMaterialSection, type MaterialSection } from '@/engine/industry/groupSummary';
import type { MadeMaterialKind } from '@/engine/industry/groupSummary';
import type { BuyMaterialRow } from './useGroupBuyRows';

export type MaterialFilter = 'all' | 'short' | 'unpriced' | 'shared';

export interface ShoppingRow extends BuyMaterialRow {
  section: MaterialSection;
  usedBy: number;
  cost: number;
}

export function shoppingRows(
  rows: readonly BuyMaterialRow[],
  kindOf: (typeID: number) => MadeMaterialKind | null,
  usedBy: (typeID: number) => number
): ShoppingRow[] {
  return rows.map((row) => ({
    ...row,
    section: madeMaterialSection(row, kindOf(row.typeID)),
    usedBy: usedBy(row.typeID),
    cost: row.remainingQuantity > 0 ? (row.lineCost * row.buyToShow) / row.remainingQuantity : 0,
  }));
}

export function matchesMaterialFilter(row: ShoppingRow, filter: MaterialFilter): boolean {
  if (filter === 'short') return row.buyToShow > 0;
  if (filter === 'unpriced') return row.unpriced && row.buyToShow > 0;
  if (filter === 'shared') return row.usedBy > 1;
  return true;
}
