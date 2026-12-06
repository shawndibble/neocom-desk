import { describe, expect, it } from 'vitest';
import { chartPriceDomain, type ChartRow } from './priceHistoryDomain';

describe('chartPriceDomain', () => {
  const rows = [
    { lowest: 8, highest: 14, average: 10, comparison: {}, buy: {}, sell: {} },
    { lowest: 11, highest: 13, average: 12, comparison: {}, buy: {}, sell: {} },
  ] as unknown as ChartRow[];
  const plotted = {
    range: true,
    average: true,
    movingAverage: false,
    comparisonIds: [],
    open: [],
  };

  it('spans the traded range while it is shown', () => {
    expect(chartPriceDomain(rows, plotted)).toEqual([8, 14]);
  });

  it('rescales to the lines still shown once the traded range is hidden', () => {
    expect(chartPriceDomain(rows, { ...plotted, range: false })).toEqual([10, 12]);
  });

  it('falls back to a unit domain when nothing priced is shown', () => {
    expect(chartPriceDomain(rows, { ...plotted, range: false, average: false })).toEqual([0, 1]);
  });
});
