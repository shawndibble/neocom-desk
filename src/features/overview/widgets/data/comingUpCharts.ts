import type { CharacterBoardItem, CharacterBoardItemKind } from '@/engine/character/board';
import {
  downtimeWindows,
  packLanes,
  spanProgress,
  type TimelineSpan,
  type TimeWindow,
} from '@/engine/timeline';
import { dayStart, nextDay, type DayZone } from '@/engine/localDay';
import { DAY_MS, HOUR_MS } from '@/lib/age';
import { formatCountdown } from '@/lib/duration';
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
  next: CharacterBoardItem;
  countdown: (item: CharacterBoardItem) => string;
}

const labelOf = (item: CharacterBoardItem) =>
  item.characterName ? `${item.subject} · ${item.characterName}` : item.subject;

function dayLabel(dayMs: number, { t, now, zone }: ChartInput): string {
  const today = dayStart(now, zone);
  if (dayMs === today) return t(`${C}.today`);
  if (dayMs === nextDay(today, zone)) return t(`${C}.tomorrow`);
  return dayMs - today < 7 * DAY_MS
    ? formatWeekday(new Date(dayMs), zone)
    : formatDateOnly(new Date(dayMs), zone);
}

function ring({ t, now, next }: ChartInput): RingChartModel {
  const progress = spanProgress({ atMs: next.deadlineMs, startMs: next.startMs }, now);
  const kind = t(KIND_LABEL[next.kind]);
  return {
    kind: 'ring',
    fraction: progress.fraction,
    color: next.kind,
    centre: formatCountdown((next.deadlineMs - now) / 1000).split(' ')[0]!,
    lines: [kind, t(`${C}.ring.${progress.basis}`)],
    summary: t(`${C}.ring.summary.${progress.basis}`, {
      subject: labelOf(next),
      kind,
      percent: Math.floor(progress.fraction * 100),
    }),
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
      label: labelOf(item),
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
  const groups = new Map<CharacterBoardItemKind, TimelineSpan[]>();
  for (const item of items) {
    const spans = groups.get(item.kind) ?? [];
    spans.push({
      key: item.id,
      label: labelOf(item),
      atMs: item.deadlineMs,
      startMs: item.startMs,
    });
    groups.set(item.kind, spans);
  }
  const packed = packLanes(groups, window, MAX_LANE_ROWS);
  const lanes = packed.slice(0, maxLanes);
  const ticks: TimelineChartModel['ticks'] = [];
  for (let day = nextDay(dayStart(window.fromMs, zone), zone); day < window.toMs;) {
    ticks.push({ key: String(day), atMs: day, label: dayLabel(day, input) });
    day = nextDay(day, zone);
  }
  const ahead = lanes.reduce(
    (sum, lane) => sum + lane.marks.filter((mark) => mark.atMs >= now).length,
    0
  );
  const droppedLanes = packed.length - lanes.length;
  return {
    kind: 'timeline',
    axis: { from: window.fromMs, to: window.toMs, now },
    nowLabel: t(`${C}.timeline.now`),
    ticks,
    bands: downtimeWindows(window),
    bandLabel: t(`${C}.timeline.downtime`),
    lanes: lanes.map((lane) => ({
      key: lane.key,
      label: t(KIND_LABEL[lane.key]),
      color: lane.key,
      rows: lane.rows,
      marks: lane.marks,
      ...(lane.hidden > 0 ? { more: t(`${C}.timeline.more`, { count: lane.hidden }) } : {}),
    })),
    ...(droppedLanes > 0
      ? { moreLanes: t(`${C}.timeline.moreLanes`, { count: droppedLanes }) }
      : {}),
    note: t(`${C}.timeline.note`),
    summary: t(`${C}.timeline.summary`, {
      count: ahead,
      days: Math.round((window.toMs - now) / DAY_MS),
      lanes: lanes.length,
    }),
  };
}

export function comingUpCharts(input: ChartInput): Partial<Record<WidgetSize, ChartModel>> {
  const { now } = input;
  return {
    S: ring(input),
    M: agenda(input),
    L: timeline(input, { fromMs: now - 2 * HOUR_MS, toMs: now + 2 * DAY_MS }, 7),
    F: timeline(input, { fromMs: now - 6 * HOUR_MS, toMs: now + 7 * DAY_MS }, 10),
  };
}
