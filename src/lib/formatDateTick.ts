import i18n from 'i18next';

const activeLocale = () => i18n.language || undefined;

function format(date: string, withYear: boolean): string {
  const [year, month, day] = date.split('-').map(Number);
  return new Date(year, month - 1, day).toLocaleDateString(activeLocale(), {
    month: 'short',
    day: 'numeric',
    ...(withYear ? { year: 'numeric' } : {}),
  });
}

export const formatDateTick = (date: string): string => format(date, false);

export const formatDateWithYear = (date: string): string => format(date, true);

export function formatIsoMonth(date: string): string {
  const [year, month] = date.split('-').map(Number);
  return new Date(year, month - 1, 1).toLocaleDateString(activeLocale(), { month: 'short' });
}

export function formatMonthYear(year: number, month: number): string {
  return new Date(year, month - 1, 1).toLocaleDateString(activeLocale(), {
    month: 'short',
    year: '2-digit',
  });
}

export function formatIsoDay(date: string): string {
  const [year, month, day] = date.split('-').map(Number);
  return new Date(year, month - 1, day).toLocaleDateString(activeLocale());
}
