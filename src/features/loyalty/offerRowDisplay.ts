import { iskToneClass } from '@/features/character/format';
import { fixed1 } from '@/lib/fixedFormat';
import { formatCount } from '@/lib/formatCount';
import type { BlueprintCatalog } from '@/features/industry/blueprintCatalog';
import type { LoyaltyOfferRow } from './offerRows';

export { buildCostOf } from './offerRows';

export const tagWordClassName =
  'shrink-0 px-1 text-[0.6875rem] font-bold tracking-widest whitespace-nowrap text-warning uppercase';

export function formatSellsPerDay(value: number): string {
  return value < 10 ? fixed1(value) : formatCount(value);
}

export function formatIskPerLp(value: number): string {
  return formatSellsPerDay(value);
}

export const LOW_SELLS_PER_DAY = 1;

export function isLowVolume(row: LoyaltyOfferRow): boolean {
  return row.sellsPerDay !== null && row.sellsPerDay < LOW_SELLS_PER_DAY;
}

export function lpShortfall(row: LoyaltyOfferRow, playerLp: number | null): number | null {
  if (playerLp === null || playerLp <= 0) return null;
  const missing = row.offer.lp_cost - playerLp;
  return missing > 0 ? missing : null;
}

export interface ItemShortfall {
  typeId: number;
  name: string;
  missing: number;
}

export function itemShortfalls(row: LoyaltyOfferRow): ItemShortfall[] {
  return row.requiredItems.flatMap((item) =>
    item.owned != null && item.owned < item.quantity
      ? [{ typeId: item.typeId, name: item.name, missing: item.quantity - item.owned }]
      : []
  );
}

export interface HeldCurrency {
  typeId: number;
  name: string;
  owned: number;
}

export function heldCurrencies(rows: readonly LoyaltyOfferRow[]): HeldCurrency[] {
  const held = new Map<number, HeldCurrency>();
  for (const row of rows) {
    const item = row.currency?.item;
    if (item && item.owned != null && !held.has(item.typeId))
      held.set(item.typeId, { typeId: item.typeId, name: item.name, owned: item.owned });
  }
  return [...held.values()];
}

export function stillNeeded(row: LoyaltyOfferRow, playerLp: number | null): string | null {
  const parts: string[] = [];
  const lp = lpShortfall(row, playerLp);
  if (lp !== null) parts.push(`${formatCount(lp)} LP`);
  for (const item of itemShortfalls(row))
    parts.push(
      row.currency ? formatCount(item.missing) : `${formatCount(item.missing)} ${item.name}`
    );
  return parts.length === 0 ? null : parts.join(' + ');
}

export function missingCount(row: LoyaltyOfferRow, playerLp: number | null): number {
  return (
    (lpShortfall(row, playerLp) ?? 0) +
    itemShortfalls(row).reduce((sum, item) => sum + item.missing, 0)
  );
}

export function isAffordable(row: LoyaltyOfferRow): boolean {
  return row.profit.affordableLp !== false && itemShortfalls(row).length === 0;
}

export function costSortValue(row: LoyaltyOfferRow): number {
  return row.offer.lp_cost || row.requiredItems.reduce((sum, item) => sum + item.quantity, 0);
}

export function iskPerLpTone(value: number | null): string {
  return value === null ? 'text-text-dim' : iskToneClass(value);
}

export function resolveLoyaltyRowItem(row: LoyaltyOfferRow): {
  typeId: number | null;
  itemName: string;
} {
  if (!row.isBlueprint) return { typeId: row.offer.type_id, itemName: row.itemName };
  return { typeId: row.productTypeId, itemName: row.productName ?? row.itemName };
}

export function outputUnitsOf(
  row: LoyaltyOfferRow,
  catalog: BlueprintCatalog | null
): number | null {
  if (!row.isBlueprint) return row.offer.quantity;
  return catalog?.byBlueprintTypeID.get(row.offer.type_id)?.blueprint.products[0]?.quantity ?? null;
}
