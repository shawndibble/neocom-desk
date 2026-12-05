import type { MiningLedgerEntry } from '../miningTax/types';
import { isOpenDay } from './billable';
import type { ObservedMiningEntry } from './types';

type Mined = Pick<MiningLedgerEntry, 'characterId' | 'date' | 'solarSystemId' | 'oreLines'>;

export interface PricedBook {
  characterIds: readonly number[];
  startDate: string;
  graceHours?: number;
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
  const open = entries.filter(
    (e) =>
      book.characterIds.includes(e.characterId) &&
      e.date >= book.startDate &&
      isOpenDay(book, e.date, now)
  );
  const priced = [...book.observed, ...open];
  return {
    typeIds: [...new Set(priced.flatMap((o) => o.oreLines.map((l) => l.typeId)))].sort(
      (a, b) => a - b
    ),
    dates: [...new Set(priced.map((o) => o.date))].sort(),
  };
}
