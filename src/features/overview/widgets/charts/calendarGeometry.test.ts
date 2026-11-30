import { describe, expect, it } from 'vitest';
import {
  CALENDAR_STEPS,
  calendarLayout,
  calendarMaxWidthRem,
  calendarScale,
  calendarStep,
  scaleFor,
  type CalendarDay,
} from './calendarGeometry';

const run = (from: Date, count: number, value = 1): CalendarDay[] =>
  Array.from({ length: count }, (_, i) => {
    const d = new Date(from.getFullYear(), from.getMonth(), from.getDate() + i);
    return { key: `d${i}`, dayMs: d.getTime(), value };
  });

const MONDAY = new Date(2026, 10, 2);
const THURSDAY = new Date(2026, 10, 5);

describe('calendarLayout', () => {
  it('starts a week column on the given weekday', () => {
    const { cells, weeks } = calendarLayout(run(MONDAY, 14), 1);
    expect(cells.map((c) => c.row)).toEqual([0, 1, 2, 3, 4, 5, 6, 0, 1, 2, 3, 4, 5, 6]);
    expect(cells.map((c) => c.col)).toEqual([0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 1, 1, 1]);
    expect(weeks).toBe(2);
  });

  it('places a mid-week first day on its weekday row and wraps to the next column', () => {
    const { cells, weeks } = calendarLayout(run(THURSDAY, 5), 1);
    expect(cells.map((c) => [c.col, c.row])).toEqual([
      [0, 3],
      [0, 4],
      [0, 5],
      [0, 6],
      [1, 0],
    ]);
    expect(weeks).toBe(2);
  });

  it('honours a Sunday week start', () => {
    const { cells } = calendarLayout(run(MONDAY, 7), 0);
    expect(cells.map((c) => [c.col, c.row])).toEqual([
      [0, 1],
      [0, 2],
      [0, 3],
      [0, 4],
      [0, 5],
      [0, 6],
      [1, 0],
    ]);
  });

  it('lays 90 days out in 13 or 14 week columns', () => {
    expect(calendarLayout(run(MONDAY, 91), 1).weeks).toBe(13);
    expect(calendarLayout(run(THURSDAY, 90), 1).weeks).toBe(14);
  });

  it('has no columns for no days', () => {
    expect(calendarLayout([], 1)).toEqual({ cells: [], weeks: 0 });
  });
});

describe('calendarStep', () => {
  it('buckets the magnitude into steps against the max', () => {
    expect(calendarStep(100, 100)).toBe(CALENDAR_STEPS);
    expect(calendarStep(76, 100)).toBe(4);
    expect(calendarStep(75, 100)).toBe(3);
    expect(calendarStep(26, 100)).toBe(2);
    expect(calendarStep(1, 100)).toBe(1);
  });

  it('uses the magnitude, so a loss steps like a gain', () => {
    expect(calendarStep(-60, 100)).toBe(3);
  });

  it('gives zero and empty data step 0, and clamps above the max', () => {
    expect(calendarStep(0, 100)).toBe(0);
    expect(calendarStep(5, 0)).toBe(0);
    expect(calendarStep(500, 100)).toBe(CALENDAR_STEPS);
  });
});

describe('calendarScale', () => {
  it('scales gains and losses separately when diverging, so one big purchase does not wash out every gain', () => {
    const scale = calendarScale([40, 100, -600, null], true);
    expect(scale).toEqual({ up: 100, down: 600 });
    expect(calendarStep(100, scaleFor(100, scale))).toBe(CALENDAR_STEPS);
    expect(calendarStep(-600, scaleFor(-600, scale))).toBe(CALENDAR_STEPS);
  });

  it('takes one shared magnitude when not diverging, ignoring missing days', () => {
    expect(calendarScale([3, -9, null, 4], false)).toEqual({ up: 9, down: 9 });
    expect(calendarScale([null, 0], false)).toEqual({ up: 0, down: 0 });
  });
});

describe('calendarMaxWidthRem', () => {
  it('is the weekday labels plus every week at the largest cell and its gap', () => {
    expect(calendarMaxWidthRem(5)).toBe(1.75 + 5 * 2.1875);
    expect(calendarMaxWidthRem(0)).toBe(1.75 + 2.1875);
  });
});
