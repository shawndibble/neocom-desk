import { useTranslation } from 'react-i18next';
import { formatDateOnly, formatTimeOfDay } from '@/lib/timestamp';
import { useTimeZone } from '@/lib/timeFormat';
import { formatOpStart } from '../opText';
import type { TimeWindow } from '@/engine/fleets/opView';

export function useFleetClock() {
  const { t } = useTranslation();
  const zone = useTimeZone();
  const other = zone === 'UTC' ? undefined : 'UTC';
  const list = (windows: readonly TimeWindow[], timeZone: 'UTC' | undefined) =>
    windows
      .map((w) =>
        t('fleets.attendance.range', {
          from: formatTimeOfDay(new Date(w.from), timeZone),
          to: formatTimeOfDay(new Date(w.to), timeZone),
        })
      )
      .join(', ');
  const labelled = (text: string, timeZone: 'UTC' | undefined) =>
    t(timeZone === 'UTC' ? 'fleets.list.eveTime' : 'fleets.list.localTime', { time: text });
  return {
    when: (ms: number) => formatOpStart(ms, zone, t),
    time: (ms: number) => formatTimeOfDay(new Date(ms), zone),
    day: (ms: number) => formatDateOnly(new Date(ms), zone),
    ranges: (windows: readonly TimeWindow[]) =>
      t('fleets.list.bothTimes', {
        first: zone === 'UTC' ? labelled(list(windows, zone), zone) : list(windows, zone),
        second: labelled(list(windows, other), other),
      }),
  };
}
