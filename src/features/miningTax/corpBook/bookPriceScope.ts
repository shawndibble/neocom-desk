import { isDayBillable } from '@/engine/corpTaxBook/billable';
import type { ObservedMiningEntry } from '@/engine/corpTaxBook/types';
import type { MiningLedgerEntry } from '@/engine/miningTax/types';

type Mined = Pick<MiningLedgerEntry, 'characterId' | 'date' | 'solarSystemId' | 'oreLines'>;

export interface PricedBook {
  characterIds: readonly number[];
  startDate: string;
  graceHours: number;
  lastSyncedAt?: string;
  observed: readonly ObservedMiningEntry[];
}

export interface PriceScope {
  typeIds: number[];
  dates: string[];
}

export function bookPriceScope(
  book: PricedBook,
  entries: readonly Mined[],
  now: string
): PriceScope {
  const systems = new Set(book.observed.map((o) => o.solarSystemId));
  const clock = {
    now,
    graceHours: book.graceHours,
    ...(book.lastSyncedAt !== undefined ? { lastSyncedAt: book.lastSyncedAt } : {}),
  };
  const open = entries.filter(
    (e) =>
      book.characterIds.includes(e.characterId) &&
      systems.has(e.solarSystemId) &&
      e.date >= book.startDate &&
      !isDayBillable(e.date, clock)
  );
  const priced = [...book.observed, ...open];
  return {
    typeIds: [...new Set(priced.flatMap((o) => o.oreLines.map((l) => l.typeId)))].sort(
      (a, b) => a - b
    ),
    dates: [...new Set(priced.map((o) => o.date))].sort(),
  };
}
