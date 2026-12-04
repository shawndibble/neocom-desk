import { describe, it, expect } from 'vitest';
import { stockMarketCsvColumns } from './stockMarketCsv';
import type { StockMarketRow } from './stockTargetsData';

const t = (k: string) => k;
const market = {
  listId: 'a',
  name: 'Jita',
  place: null,
  unpricedShort: 0,
  items: 5,
  out: 1,
  low: 2,
  readyToList: 3,
  costToFill: 900,
} as StockMarketRow;

describe('stockMarketCsvColumns', () => {
  it('leaves the cost blank when a price is unknown', () => {
    const cost = stockMarketCsvColumns(t).find((c) => c.header === 'stockTargets.markets.toSource');
    expect(cost?.value({ ...market, unpricedShort: 2 })).toBeUndefined();
  });

  it('exports raw numbers and the need as its word', () => {
    const values = Object.fromEntries(
      stockMarketCsvColumns(t).map((c) => [c.header, c.value(market)])
    );
    expect(values).toEqual({
      'stockTargets.markets.market': 'Jita',
      'stockTargets.markets.items': 5,
      'stockTargets.markets.out': 1,
      'stockTargets.markets.low': 2,
      'stockTargets.markets.ready': 3,
      'stockTargets.markets.toSource': 900,
      'stockTargets.markets.need': 'stockTargets.status.out',
    });
  });
});
