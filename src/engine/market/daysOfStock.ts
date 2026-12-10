import { shiftUtcDate } from '../localDay';
import { HAULING_THRESHOLDS } from './haulingMarket';

export const SOLD_PER_DAY_WINDOW_DAYS = HAULING_THRESHOLDS.historyDays;

export interface StockReading {
  date: string;
  units: number;
}

export interface DaysOfStockPoint extends StockReading {
  soldPerDay: number;
  days: number;
}

export function stockReadings(
  recordedDays: Readonly<Record<string, unknown>>,
  unitsByDay: Readonly<Record<string, number>>
): StockReading[] {
  return Object.keys(recordedDays)
    .sort()
    .map((date) => ({ date, units: unitsByDay[date] ?? 0 }));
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
