import { DOWNTIME_UTC_HOUR } from '@/engine/timeline';
import { sum } from '@/engine/math';
import { formatTimeOfDay } from '@/lib/timestamp';
import { weekdayLabels } from '@/lib/calendarGrid';
import { HOUR_MS } from '@/lib/age';
import type { Translate } from '@/lib/translate';
import type { ChartTone, PunchcardChartModel } from '../charts/types';
import { PUNCHCARD_HOURS } from '../charts/punchcardGeometry';

const WEEK_DAYS = 7;

export const weekdayOf = (ms: number): number => (new Date(ms).getUTCDay() + 6) % WEEK_DAYS;
export const weekdayName = (index: number): string => weekdayLabels('monday')[index]!;
export const hourText = (hour: number): string => formatTimeOfDay(new Date(hour * HOUR_MS), 'UTC');

export interface WeekHourGrid {
  values: number[][];
  topDay: { day: number; count: number };
  topSlot: { day: number; hour: number; count: number };
}

export function weekHourGrid(timesMs: readonly number[]): WeekHourGrid {
  const values = Array.from({ length: WEEK_DAYS }, () => Array<number>(PUNCHCARD_HOURS).fill(0));
  for (const ms of timesMs) values[weekdayOf(ms)]![new Date(ms).getUTCHours()]! += 1;
  let topSlot = { day: 0, hour: 0, count: -1 };
  values.forEach((row, day) =>
    row.forEach((count, hour) => {
      if (count > topSlot.count) topSlot = { day, hour, count };
    })
  );
  const dayTotals = values.map((row) => sum(row));
  const best = Math.max(...dayTotals);
  return { values, topDay: { day: dayTotals.indexOf(best), count: best }, topSlot };
}

export function weekHourPunchcard(
  t: Translate,
  grid: WeekHourGrid,
  spec: { color: ChartTone; note: string; summary: string }
): PunchcardChartModel {
  return {
    kind: 'punchcard',
    rows: grid.values.map((_, day) => ({ key: String(day), label: weekdayName(day) })),
    values: grid.values,
    color: spec.color,
    hourLabels: [0, 6, 12, 18].map((hour) => ({ hour, label: String(hour).padStart(2, '0') })),
    downtime: { hour: DOWNTIME_UTC_HOUR, label: t('overview.widgets.chart.timeline.downtime') },
    note: spec.note,
    summary: spec.summary,
  };
}
