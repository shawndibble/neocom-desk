import { formatIsoMonth } from '@/lib/formatDateTick';
import { formatWeekday } from '@/lib/timestamp';
import { calendarLayout } from '../charts/calendarGeometry';
import type { CalendarHeatmapChartModel } from '../charts/types';

const WEEK_STARTS_ON = 1;
const LABELLED_ROWS = [0, 2, 4];
const FIRST_MONDAY = { year: 2024, month: 0, day: 1 };
const MONTH_STARTS_BY = 7;
const LEAD_MONTH_BY = 17;

export interface CalendarDayValue {
  day: string;
  value: number | null;
}

type CalendarFrame = Pick<
  CalendarHeatmapChartModel,
  'days' | 'weekStartsOn' | 'weekdayLabels' | 'monthLabels'
>;

const localDayMs = (day: string): number => {
  const [year, month, date] = day.split('-').map(Number);
  return new Date(year!, month! - 1, date!).getTime();
};

const dayOfMonth = (day: string): number => Number(day.slice(8, 10));

export function calendarFrame(values: readonly CalendarDayValue[]): CalendarFrame {
  const days = values.map(({ day, value }) => ({ key: day, dayMs: localDayMs(day), value }));
  const { cells } = calendarLayout(days, WEEK_STARTS_ON);
  const seen = new Set<string>();
  const monthLabels = cells.flatMap((cell, i) => {
    const month = cell.key.slice(0, 7);
    const date = dayOfMonth(cell.key);
    const labelled = date <= MONTH_STARTS_BY || (i === 0 && date <= LEAD_MONTH_BY);
    if (seen.has(month) || !labelled) return [];
    seen.add(month);
    return [{ col: cell.col, label: formatIsoMonth(cell.key) }];
  });
  return {
    days,
    weekStartsOn: WEEK_STARTS_ON,
    weekdayLabels: LABELLED_ROWS.map((row) => ({
      row,
      label: formatWeekday(new Date(FIRST_MONDAY.year, FIRST_MONDAY.month, FIRST_MONDAY.day + row)),
    })),
    monthLabels,
  };
}
