import { formatCalendarTimestamp, formatTimeOfDay } from '@/lib/timestamp';
import { useTimeZone } from '@/lib/timeFormat';

export function useFleetClock() {
  const zone = useTimeZone();
  const suffix = zone === 'UTC' ? ' EVE' : '';
  return {
    zone: suffix,
    when: (ms: number) => `${formatCalendarTimestamp(new Date(ms), zone)}${suffix}`,
    time: (ms: number) => formatTimeOfDay(new Date(ms), zone),
  };
}
