import { downtimeWindows, type TimeWindow } from '@/engine/timeline';
import { dayStart, nextDay, type DayZone } from '@/engine/localDay';
import { DAY_MS } from '@/lib/age';
import { formatDateOnly, formatWeekday } from '@/lib/timestamp';
import type { Translate } from '@/lib/translate';
import type { TimelineChartModel } from '../charts/types';

const T = 'overview.widgets.chart.timeline';

export interface FrameClock {
  t: Translate;
  now: number;
  zone: DayZone;
}

export type TimelineFrame = Pick<
  TimelineChartModel,
  'axis' | 'nowLabel' | 'ticks' | 'bands' | 'bandLabel'
>;

export function dayLabel(dayMs: number, { t, now, zone }: FrameClock): string {
  const today = dayStart(now, zone);
  if (dayMs === today) return t(`${T}.today`);
  if (dayMs === nextDay(today, zone)) return t(`${T}.tomorrow`);
  return dayMs - today < 7 * DAY_MS
    ? formatWeekday(new Date(dayMs), zone)
    : formatDateOnly(new Date(dayMs), zone);
}

export function timelineFrame(clock: FrameClock, window: TimeWindow): TimelineFrame {
  const { t, now, zone } = clock;
  const ticks: TimelineChartModel['ticks'] = [];
  for (let day = nextDay(dayStart(window.fromMs, zone), zone); day < window.toMs;) {
    ticks.push({ key: String(day), atMs: day, label: dayLabel(day, clock) });
    day = nextDay(day, zone);
  }
  return {
    axis: { from: window.fromMs, to: window.toMs, now },
    nowLabel: t(`${T}.now`),
    ticks,
    bands: downtimeWindows(window),
    bandLabel: t(`${T}.downtime`),
  };
}

export const laneMore = (t: Translate, hidden: number): { more?: string } =>
  hidden > 0 ? { more: t(`${T}.more`, { count: hidden }) } : {};

export const windowDays = (window: TimeWindow, now: number) =>
  Math.round((window.toMs - now) / DAY_MS);
