import { MINUTE_MS } from '@/lib/age';
import {
  formatCalendarTimestamp,
  formatDateOnly,
  formatFullTimestamp,
  formatTimeOfDay,
  formatWeekday,
} from '@/lib/timestamp';
import type { Translate } from '@/lib/translate';
import type { FleetOp } from '@/engine/fleets/types';

export { audienceLabel } from './fleetLabels';

export const shareLinkFor = (opId: string) =>
  new URL(`/share/fleet/${opId}`, window.location.origin).href;

export const opLinkFor = (op: Pick<FleetOp, 'id' | 'audience'>) =>
  op.audience.kind === 'link'
    ? shareLinkFor(op.id)
    : new URL(`/fleets/${op.id}`, window.location.origin).href;

const yearIn = (date: Date, timeZone: 'UTC' | undefined) =>
  timeZone === 'UTC' ? date.getUTCFullYear() : date.getFullYear();

function dated(date: Date, timeZone: 'UTC' | undefined, now: Date): string {
  return yearIn(date, timeZone) === yearIn(now, timeZone)
    ? `${formatWeekday(date, timeZone)} ${formatCalendarTimestamp(date, timeZone)}`
    : formatFullTimestamp(date, timeZone);
}

export function formatOpStart(
  ms: number,
  timeZone: 'UTC' | undefined,
  t: Translate,
  now = Date.now()
): string {
  const date = new Date(ms);
  const sameDay = formatDateOnly(date, 'UTC') === formatDateOnly(date);
  const inZone = (zone: 'UTC' | undefined, text: string) =>
    t(zone === 'UTC' ? 'fleets.list.eveTime' : 'fleets.list.localTime', { time: text });
  const other = timeZone === 'UTC' ? undefined : 'UTC';
  const second = sameDay ? formatTimeOfDay(date, other) : dated(date, other, new Date(now));
  const first = dated(date, timeZone, new Date(now));
  return t('fleets.list.bothTimes', {
    first: timeZone === 'UTC' ? inZone('UTC', first) : first,
    second: inZone(other, second),
  });
}

export function toDateTimeInput(ms: number, zone: 'local' | 'eve'): string {
  const shift = zone === 'eve' ? 0 : new Date(ms).getTimezoneOffset() * MINUTE_MS;
  return new Date(ms - shift).toISOString().slice(0, 16);
}

export function fromDateTimeInput(value: string, zone: 'local' | 'eve'): number | null {
  const ms = Date.parse(zone === 'eve' ? `${value}Z` : value);
  return Number.isNaN(ms) ? null : ms;
}
