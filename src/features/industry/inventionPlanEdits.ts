import type { InventionPlanSettings } from '@/db';
import { effectivePrice, type BpcContractRow } from '@/engine/contracts/bpcSearch';
import { splitInventionAttempts, type InventorCapacity } from '@/engine/industry/invention';
import type { InventionComparableAsk } from './inventionPlanModel';

export function withInventionSettings(
  settings: InventionPlanSettings,
  change: Partial<InventionPlanSettings>
): InventionPlanSettings {
  const next: InventionPlanSettings = { ...settings, ...change };
  for (const key of Object.keys(change) as (keyof InventionPlanSettings)[]) {
    if (change[key] === undefined) delete next[key];
  }
  return next;
}

export function splitAttemptsRecord(
  total: number,
  inventors: readonly (InventorCapacity & { characterId: number })[]
): Record<number, number> {
  const split = splitInventionAttempts(total, inventors);
  return Object.fromEntries(inventors.map((inventor, i) => [inventor.characterId, split[i]!]));
}

export interface InventionAskRow extends InventionComparableAsk {
  contractId: number;
  te: number;
  locationId: number;
}

export function comparableInventionAsks(
  rows: readonly BpcContractRow[],
  blueprintTypeID: number,
  tier: { me: number; runs: number }
): InventionAskRow[] {
  const asks = rows.flatMap((row): InventionAskRow[] => {
    const price = effectivePrice(row);
    const priced = !row.isAuction || row.buyout !== undefined;
    if (
      row.typeId !== blueprintTypeID ||
      row.isMultiType ||
      row.runs <= 0 ||
      row.quantity <= 0 ||
      price <= 0 ||
      !priced ||
      row.requestedPlex
    ) {
      return [];
    }
    return [
      {
        contractId: row.contractId,
        me: row.me,
        te: row.te,
        runs: row.runs,
        price: price / row.quantity,
        locationId: row.locationId,
      },
    ];
  });
  const matches = (ask: InventionAskRow) => ask.me === tier.me && ask.runs === tier.runs;
  return asks.sort(
    (a, b) => Number(matches(b)) - Number(matches(a)) || a.price / a.runs - b.price / b.runs
  );
}
