import { activeLocale } from '@/i18n/activeLocale';
function clockFor(timeZone: string | undefined): Intl.DateTimeFormatOptions {
  return timeZone === 'UTC' ? { hourCycle: 'h23' } : {};
}

const formatters = new Map<Intl.DateTimeFormatOptions, Map<string, Intl.DateTimeFormat>>();

function hostZoneKey(): string {
  const january = new Date(2026, 0, 1).getTimezoneOffset();
  const july = new Date(2026, 6, 1).getTimezoneOffset();
  return `local ${january} ${july}`;
}

function format(date: Date, options: Intl.DateTimeFormatOptions, timeZone?: string): string {
  if (Number.isNaN(date.getTime())) return 'Invalid Date';
  const zoneKey = `${activeLocale() ?? ''}|${timeZone ?? hostZoneKey()}`;
  let byZone = formatters.get(options);
  if (!byZone) formatters.set(options, (byZone = new Map()));
  let formatter = byZone.get(zoneKey);
  if (!formatter) {
    formatter = new Intl.DateTimeFormat(activeLocale(), {
      ...options,
      ...clockFor(timeZone),
      timeZone,
    });
    byZone.set(zoneKey, formatter);
  }
  return formatter.format(date);
}

const TIMESTAMP_OPTIONS: Intl.DateTimeFormatOptions = {
  year: 'numeric',
  month: 'numeric',
  day: 'numeric',
  hour: 'numeric',
  minute: '2-digit',
};

export function formatTimestamp(date: Date, timeZone?: string): string {
  return format(date, TIMESTAMP_OPTIONS, timeZone);
}

const DATE_ONLY_OPTIONS: Intl.DateTimeFormatOptions = {
  year: 'numeric',
  month: 'numeric',
  day: 'numeric',
};

export function formatDateOnly(date: Date, timeZone?: string): string {
  return format(date, DATE_ONLY_OPTIONS, timeZone);
}

const CALENDAR_OPTIONS: Intl.DateTimeFormatOptions = {
  month: 'short',
  day: 'numeric',
  hour: 'numeric',
  minute: '2-digit',
};

export function formatCalendarTimestamp(date: Date, timeZone?: string): string {
  return format(date, CALENDAR_OPTIONS, timeZone);
}

const FULL_OPTIONS: Intl.DateTimeFormatOptions = {
  weekday: 'short',
  year: 'numeric',
  month: 'short',
  day: 'numeric',
  hour: 'numeric',
  minute: '2-digit',
};

export function formatFullTimestamp(date: Date, timeZone?: string): string {
  return format(date, FULL_OPTIONS, timeZone);
}

const TIME_OPTIONS: Intl.DateTimeFormatOptions = { hour: '2-digit', minute: '2-digit' };

export function formatTimeOfDay(date: Date, timeZone?: string): string {
  return format(date, TIME_OPTIONS, timeZone);
}

const SPLIT_TIME_OPTIONS: Intl.DateTimeFormatOptions = { hour: 'numeric', minute: '2-digit' };

export function splitTimestamp(date: Date, timeZone?: string): { date: string; time: string } {
  const full = formatTimestamp(date, timeZone);
  const time = format(date, SPLIT_TIME_OPTIONS, timeZone);
  if (!time || !full.endsWith(time)) return { date: full, time: '' };
  return { date: full.slice(0, full.length - time.length), time };
}

const WEEKDAY_OPTIONS: Intl.DateTimeFormatOptions = { weekday: 'short' };

export function formatWeekday(date: Date, timeZone?: string): string {
  return format(date, WEEKDAY_OPTIONS, timeZone);
}

const MONTH_DAY_OPTIONS: Intl.DateTimeFormatOptions = { month: 'short', day: 'numeric' };

export function formatMonthDay(date: Date, timeZone?: string): string {
  return format(date, MONTH_DAY_OPTIONS, timeZone);
}
