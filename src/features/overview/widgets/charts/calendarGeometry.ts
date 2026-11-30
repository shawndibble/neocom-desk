export const CALENDAR_STEPS = 4;
export const CALENDAR_ROWS = 7;
export const CALENDAR_LABEL_REM = 1.75;
export const CALENDAR_GAP_REM = 0.1875;
export const CALENDAR_CELL_MAX_REM = 2;

export const calendarMaxWidthRem = (weeks: number): number =>
  CALENDAR_LABEL_REM + Math.max(1, weeks) * (CALENDAR_CELL_MAX_REM + CALENDAR_GAP_REM);

export interface CalendarDay {
  key: string;
  dayMs: number;
  value: number | null;
}

export interface CalendarCell extends CalendarDay {
  row: number;
  col: number;
}

export const weekdayRow = (dayMs: number, weekStartsOn: number): number =>
  (new Date(dayMs).getDay() - weekStartsOn + CALENDAR_ROWS) % CALENDAR_ROWS;

export function calendarLayout(
  days: readonly CalendarDay[],
  weekStartsOn: number
): { cells: CalendarCell[]; weeks: number } {
  let col = 0;
  let previous = -1;
  const cells = days.map((day): CalendarCell => {
    const row = weekdayRow(day.dayMs, weekStartsOn);
    if (previous >= 0 && row <= previous) col += 1;
    previous = row;
    return { ...day, row, col };
  });
  return { cells, weeks: cells.length > 0 ? col + 1 : 0 };
}

export interface CalendarScale {
  up: number;
  down: number;
}

export function calendarScale(
  values: readonly (number | null)[],
  diverging: boolean
): CalendarScale {
  const up = values.reduce<number>((top, value) => Math.max(top, value ?? 0), 0);
  const down = values.reduce<number>((top, value) => Math.max(top, -(value ?? 0)), 0);
  if (diverging) return { up, down };
  const both = Math.max(up, down);
  return { up: both, down: both };
}

export const scaleFor = (value: number, scale: CalendarScale): number =>
  value < 0 ? scale.down : scale.up;

export function calendarStep(value: number, max: number): number {
  if (value === 0 || max <= 0) return 0;
  const share = Math.min(1, Math.abs(value) / max);
  return Math.max(1, Math.ceil(share * CALENDAR_STEPS));
}
