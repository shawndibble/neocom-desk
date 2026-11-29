import type { CharacterBoardItem } from '@/engine/character/board';
import {
  boardTimelineLanes,
  clockProgress,
  downtimeWindows,
  type TimeWindow,
} from '@/engine/character/boardTimeline';
import { dayStart, nextDay, type DayZone } from '@/engine/localDay';
import { DAY_MS, HOUR_MS } from '@/lib/age';
import { formatDateOnly, formatWeekday } from '@/lib/timestamp';
import type { Translate } from '@/lib/translate';
import { KIND_LABEL } from '@/features/character/calendarKindLabels';
import { comingUpEventSeverity } from '../../data/boardSeverity';
import type {
  AgendaChartModel,
  ChartModel,
  RingChartModel,
  TimelineChartModel,
} from '../charts/types';
import type { WidgetSize } from '../kinds';

const C = 'overview.widgets.comingUp.chart';
const MAX_LANE_ROWS = 3;

interface ChartInput {
  t: Translate;
  now: number;
  zone: DayZone;
  items: readonly CharacterBoardItem[];
  countdown: (item: CharacterBoardItem) => string;
}

function dayLabel(dayMs: number, { t, now, zone }: ChartInput): string {
  const today = dayStart(now, zone);
  if (dayMs === today) return t(`${C}.today`);
  if (dayMs === nextDay(today, zone)) return t(`${C}.tomorrow`);
  return dayMs - today < 7 * DAY_MS
    ? formatWeekday(new Date(dayMs), zone)
    : formatDateOnly(new Date(dayMs), zone);
}

function ring(input: ChartInput, next: CharacterBoardItem): RingChartModel {
  const { t, now } = input;
  const progress = clockProgress(next, now);
  const percent = Math.round(progress.fraction * 100);
  const kind = t(KIND_LABEL[next.kind]);
  return {
    kind: 'ring',
    fraction: progress.fraction,
    clock: next.kind,
    centre: `${percent}%`,
    lines: [kind, progress.basis === 'elapsed' ? t(`${C}.ring.elapsed`) : t(`${C}.ring.day`)],
    summary: t(`${C}.ring.summary`, { subject: next.subject, kind, percent }),
  };
}

function agenda(input: ChartInput): AgendaChartModel {
  const { t, now, zone, items, countdown } = input;
  const days = new Map<number, AgendaChartModel['days'][number]>();
  for (const item of items) {
    const day = dayStart(Math.max(item.deadlineMs, now), zone);
    const group = days.get(day) ?? { key: String(day), label: dayLabel(day, input), rows: [] };
    group.rows.push({
      key: item.id,
      label: item.subject,
      when: countdown(item),
      clock: item.kind,
      tone: comingUpEventSeverity(item.deadlineMs, now),
    });
    days.set(day, group);
  }
  return {
    kind: 'agenda',
    days: [...days.values()],
    summary: t(`${C}.agenda.summary`, { count: items.length }),
  };
}

function timeline(input: ChartInput, window: TimeWindow, maxLanes: number): TimelineChartModel {
  const { t, now, zone, items } = input;
  const lanes = boardTimelineLanes(items, window, maxLanes, MAX_LANE_ROWS);
  const ticks: TimelineChartModel['ticks'] = [];
  for (let day = nextDay(dayStart(window.fromMs, zone), zone); day < window.toMs;) {
    ticks.push({ key: String(day), atMs: day, label: dayLabel(day, input) });
    day = nextDay(day, zone);
  }
  const shown = lanes.reduce((sum, lane) => sum + lane.marks.length, 0);
  return {
    kind: 'timeline',
    wide: true,
    axis: { from: window.fromMs, to: window.toMs, now },
    nowLabel: t(`${C}.timeline.now`),
    ticks,
    bands: downtimeWindows(window.fromMs, window.toMs),
    bandLabel: t(`${C}.timeline.downtime`),
    lanes: lanes.map((lane) => ({
      key: lane.kind,
      label: t(KIND_LABEL[lane.kind]),
      clock: lane.kind,
      rows: lane.rows,
      ...(lane.hidden > 0 ? { more: t(`${C}.timeline.more`, { count: lane.hidden }) } : {}),
      marks: lane.marks.map((mark) => ({
        key: mark.key,
        atMs: mark.atMs,
        label: mark.subject,
        row: mark.row,
        ...(mark.startMs === undefined ? {} : { startMs: mark.startMs }),
      })),
    })),
    note: t(`${C}.timeline.note`),
    summary: t(`${C}.timeline.summary`, {
      count: shown,
      days: Math.round((window.toMs - now) / DAY_MS),
      lanes: lanes.length,
    }),
  };
}

export function comingUpCharts(
  input: ChartInput
): Partial<Record<WidgetSize, ChartModel>> | undefined {
  const next = input.items.find((item) => item.deadlineMs > input.now);
  if (!next) return undefined;
  const { now } = input;
  return {
    S: ring(input, next),
    M: agenda(input),
    L: timeline(input, { fromMs: now - 2 * HOUR_MS, toMs: now + 2 * DAY_MS }, 7),
    F: timeline(input, { fromMs: now - 6 * HOUR_MS, toMs: now + 7 * DAY_MS }, 10),
  };
}
