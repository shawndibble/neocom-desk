import { NEAR_BEST_BAND } from '../../../functions/src/openPricesKeys';
import { shiftUtcDate } from '../localDay';
import { HAULING_THRESHOLDS } from './haulingMarket';

export { NEAR_BEST_BAND };

export const SOLD_PER_DAY_WINDOW_DAYS = HAULING_THRESHOLDS.historyDays;

export interface StockReading {
  date: string;
  units: number;
}

export interface DaysOfStockPoint extends StockReading {
  soldPerDay: number;
  days: number;
}

export function stockReadings(series: {
  dates: readonly string[];
  stock?: readonly (number | null)[];
}): StockReading[] {
  const readings: StockReading[] = [];
  series.dates.forEach((date, i) => {
    const units = series.stock?.[i];
    if (typeof units === 'number' && Number.isFinite(units)) readings.push({ date, units });
  });
  return readings.sort((a, b) => a.date.localeCompare(b.date));
}

export function daysOfStock(
  readings: readonly StockReading[],
  history: readonly { date: string; volume: number }[],
  windowDays: number = SOLD_PER_DAY_WINDOW_DAYS
): DaysOfStockPoint[] {
  const points: DaysOfStockPoint[] = [];
  for (const { date, units } of readings) {
    const from = shiftUtcDate(date, -(windowDays - 1));
    const sold = history.reduce(
      (sum, day) => (day.date >= from && day.date <= date ? sum + day.volume : sum),
      0
    );
    if (!(sold > 0)) continue;
    const soldPerDay = sold / windowDays;
    points.push({ date, units, soldPerDay, days: units / soldPerDay });
  }
  return points;
}
