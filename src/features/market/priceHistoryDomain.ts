import type { DaysOfStockPoint } from '@/engine/market/daysOfStock';
import type { MarketHistoryPoint } from '@/engine/market/priceHistory';
import type { OpenPriceSide } from '@/engine/market/priceHistoryOpen';

export interface ChartRow extends Partial<Omit<MarketHistoryPoint, 'date'>> {
  date: string;
  dateLabel: string;
  range: [number, number] | undefined;
  movingAverage: number | undefined;
  comparison: Readonly<Record<number, number>>;
  buy: Readonly<Record<number, number>>;
  sell: Readonly<Record<number, number>>;
  destroyed: number | undefined;
  daysOfStock?: DaysOfStockPoint;
}

export interface PlottedPrices {
  range: boolean;
  average: boolean;
  movingAverage: boolean;
  comparisonIds: readonly number[];
  open: readonly { regionId: number; side: OpenPriceSide }[];
}

export function chartPriceDomain(
  rows: readonly ChartRow[],
  plotted: PlottedPrices
): [number, number] {
  let lo = Infinity;
  let hi = -Infinity;
  for (const row of rows) {
    const values = [
      ...(plotted.range ? [row.lowest, row.highest] : []),
      ...(plotted.average ? [row.average] : []),
      ...(plotted.movingAverage ? [row.movingAverage] : []),
      ...plotted.comparisonIds.map((id) => row.comparison[id]),
      ...plotted.open.map(({ regionId, side }) => row[side][regionId]),
    ];
    for (const value of values) {
      if (value === undefined) continue;
      lo = Math.min(lo, value);
      hi = Math.max(hi, value);
    }
  }
  if (!Number.isFinite(lo) || !Number.isFinite(hi)) return [0, 1];
  if (lo === hi) {
    const pad = Math.abs(lo) * 0.05 || 1;
    return [lo - pad, hi + pad];
  }
  return [lo, hi];
}
