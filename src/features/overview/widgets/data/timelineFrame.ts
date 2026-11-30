import {
  downtimeWindows,
  packLane,
  type PlacedSpan,
  type TimelineSpan,
  type TimeWindow,
} from '@/engine/timeline';
import { dayStart, nextDay, type DayZone } from '@/engine/localDay';
import { DAY_MS } from '@/lib/age';
import { formatDateOnly, formatWeekday } from '@/lib/timestamp';
import type { Translate } from '@/lib/translate';
import type { ChartTone, TimelineChartModel } from '../charts/types';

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

export const marksAhead = (marks: readonly PlacedSpan[], now: number, window: TimeWindow) =>
  marks.filter((mark) => mark.atMs >= now && mark.atMs <= window.toMs).length;

export interface EntityLane {
  key: string;
  label: string;
  spans: readonly TimelineSpan[];
  detail?: string;
  color?: ChartTone;
  group?: string;
}

export interface EntityLanes {
  lanes: readonly EntityLane[];
  maxLanes: number;
  maxRows: number;
  color: ChartTone;
  note: string;
  moreLanes: (count: number) => string;
  summary: (counts: { ahead: number; shown: number; days: number }) => string;
}

const groupOf = (lane: EntityLane) => lane.group ?? lane.key;

export function capLanes<T extends EntityLane>(
  lanes: readonly T[],
  maxLanes: number
): { shown: T[]; groups: number; dropped: number } {
  const kept = lanes.slice(0, maxLanes);
  const cut = lanes[maxLanes];
  const whole = cut === undefined ? kept : kept.filter((lane) => groupOf(lane) !== groupOf(cut));
  const shown = whole.length > 0 ? whole : kept;
  const groups = new Set(shown.map(groupOf)).size;
  return { shown, groups, dropped: new Set(lanes.map(groupOf)).size - groups };
}

export function entityLanes(
  clock: FrameClock,
  window: TimeWindow,
  spec: EntityLanes
): TimelineChartModel {
  const { t, now } = clock;
  const capped = capLanes(spec.lanes, spec.maxLanes);
  const shown = capped.shown.map((lane, i) => ({
    lane,
    packed: packLane(lane.spans, window, spec.maxRows),
    continues: lane.group !== undefined && capped.shown[i - 1]?.group === lane.group,
  }));
  const { dropped } = capped;
  const ahead = shown.reduce((sum, { packed }) => sum + marksAhead(packed.marks, now, window), 0);
  return {
    kind: 'timeline',
    ...timelineFrame(clock, window),
    lanes: shown.map(({ lane, packed, continues }) => ({
      key: lane.key,
      label: lane.label,
      color: lane.color ?? spec.color,
      rows: packed.rows,
      marks: packed.marks,
      ...(lane.detail === undefined ? {} : { detail: lane.detail }),
      ...laneMore(t, packed.hidden),
      ...(continues ? { continues } : {}),
    })),
    ...(dropped > 0 ? { moreLanes: spec.moreLanes(dropped) } : {}),
    note: spec.note,
    summary: spec.summary({ ahead, shown: capped.groups, days: windowDays(window, now) }),
  };
}
