import { describe, expect, it } from 'vitest';
import { shiftUtcDate } from '../localDay';
import { SOLD_PER_DAY_WINDOW_DAYS, daysOfStock, stockReadings } from './daysOfStock';

const DAY = '2026-12-11';

function volumes(perDay: number, days: number, end: string = DAY) {
  return Array.from({ length: days }, (_, i) => ({
    date: shiftUtcDate(end, -i),
    volume: perDay,
  }));
}

describe('stockReadings', () => {
  it('reads a recorded day the type was not listed on as nothing in stock', () => {
    expect(
      stockReadings({ '2026-12-10': 1425, '2026-12-11': 1430 }, { '2026-12-11': 500 })
    ).toEqual([
      { date: '2026-12-10', units: 0 },
      { date: '2026-12-11', units: 500 },
    ]);
  });

  it('has no reading for a day that was not recorded', () => {
    expect(stockReadings({ '2026-12-11': 1425 }, { '2026-12-09': 40, '2026-12-11': 500 })).toEqual([
      { date: '2026-12-11', units: 500 },
    ]);
  });
});

describe('daysOfStock', () => {
  it('divides the units listed by the region Sold/day of the window ending that day', () => {
    const [point] = daysOfStock([{ date: DAY, units: 600 }], volumes(100, 60));
    expect(point).toEqual({ date: DAY, units: 600, soldPerDay: 100, days: 6 });
  });

  it('averages over the whole window, counting days without a trade as zero', () => {
    const history = volumes(300, 10);
    const [point] = daysOfStock([{ date: DAY, units: 600 }], history);
    expect(point.soldPerDay).toBe((300 * 10) / SOLD_PER_DAY_WINDOW_DAYS);
    expect(point.days).toBe(6);
  });

  it('uses each day its own trailing window', () => {
    const history = [...volumes(200, 30, DAY), ...volumes(100, 30, shiftUtcDate(DAY, -30))];
    const points = daysOfStock(
      [
        { date: shiftUtcDate(DAY, -30), units: 600 },
        { date: DAY, units: 600 },
      ],
      history
    );
    expect(points.map((p) => p.days)).toEqual([6, 3]);
  });

  it('has no point where nothing sold in the window', () => {
    expect(daysOfStock([{ date: DAY, units: 600 }], volumes(100, 5, '2026-10-01'))).toEqual([]);
  });

  it('shows an empty shelf as zero days', () => {
    expect(daysOfStock([{ date: DAY, units: 0 }], volumes(100, 30))[0].days).toBe(0);
  });
});
