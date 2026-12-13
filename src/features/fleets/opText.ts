import { MINUTE_MS } from '@/lib/age';
import { formatCalendarTimestamp, formatWeekday } from '@/lib/timestamp';
import type { Translate } from '@/lib/translate';

export { audienceLabel } from './fleetLabels';

export const shareLinkFor = (opId: string) =>
  new URL(`/share/fleet/${opId}`, window.location.origin).href;

export function formatOpStart(ms: number, timeZone: 'UTC' | undefined, t: Translate): string {
  const date = new Date(ms);
  const text = `${formatWeekday(date, timeZone)} ${formatCalendarTimestamp(date, timeZone)}`;
  return timeZone === 'UTC' ? t('fleets.list.eveTime', { time: text }) : text;
}

export function toDateTimeInput(ms: number, zone: 'local' | 'eve'): string {
  const shift = zone === 'eve' ? 0 : new Date(ms).getTimezoneOffset() * MINUTE_MS;
  return new Date(ms - shift).toISOString().slice(0, 16);
}

export function fromDateTimeInput(value: string, zone: 'local' | 'eve'): number | null {
  const ms = Date.parse(zone === 'eve' ? `${value}Z` : value);
  return Number.isNaN(ms) ? null : ms;
}
