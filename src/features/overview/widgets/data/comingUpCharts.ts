import type { CharacterBoardItem, CharacterBoardItemKind } from '@/engine/character/board';
import { packLanes, spanProgress, type TimelineSpan, type TimeWindow } from '@/engine/timeline';
import { dayStart, nextDay } from '@/engine/localDay';
import { clamp } from '@/engine/math';
import { DAY_MS, HOUR_MS } from '@/lib/age';
import { countdownLead } from '@/lib/duration';
import { formatMonthDay } from '@/lib/timestamp';
import { KIND_LABEL } from '@/features/character/calendarKindLabels';
import { comingUpEventSeverity } from '../../data/boardSeverity';
import type {
  AgendaChartModel,
  ChartModel,
  RingChartModel,
  TimelineChartModel,
} from '../charts/types';
import type { WidgetSize } from '../kinds';
import {
  dayLabel,
  laneMore,
  marksAhead,
  timelineFrame,
  windowDays,
  type FrameClock,
} from './timelineFrame';

const C = 'overview.widgets.comingUp.chart';
const MAX_LANE_ROWS = 3;

interface ChartInput extends FrameClock {
  items: readonly CharacterBoardItem[];
  timelineItems?: readonly CharacterBoardItem[];
  next: CharacterBoardItem;
  countdown: (item: CharacterBoardItem) => string;
}

const labelOf = (item: CharacterBoardItem) =>
  item.characterName ? `${item.subject} · ${item.characterName}` : item.subject;

function ring({ t, now, next }: ChartInput): RingChartModel {
  const progress = spanProgress({ atMs: next.deadlineMs, startMs: next.startMs }, now);
  const kind = t(KIND_LABEL[next.kind]);
  return {
    kind: 'ring',
    fraction: progress.fraction,
    color: next.kind,
    centre: countdownLead((next.deadlineMs - now) / 1000),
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

const spanOf = (item: CharacterBoardItem): TimelineSpan => ({
  key: item.id,
  label: labelOf(item),
  ...(item.range
    ? { atMs: item.range.endMs, startMs: item.range.startMs }
    : { atMs: item.deadlineMs, startMs: item.startMs }),
});

export function timelineSpans(
  items: readonly CharacterBoardItem[],
  fromMs: number
): Map<CharacterBoardItemKind, TimelineSpan[]> {
  const ranged = new Set(items.filter((item) => item.range).map((item) => item.sourceId));
  const groups = new Map<CharacterBoardItemKind, { soonest: number; spans: TimelineSpan[] }>();
  for (const item of items) {
    if (item.muted && item.detailId !== undefined && ranged.has(item.detailId)) continue;
    const span = spanOf(item);
    if (span.atMs < fromMs) continue;
    const group = groups.get(item.kind) ?? { soonest: item.deadlineMs, spans: [] };
    group.soonest = Math.min(group.soonest, item.deadlineMs);
    group.spans.push(span);
    groups.set(item.kind, group);
  }
  return new Map(
    [...groups]
      .sort(([, a], [, b]) => a.soonest - b.soonest)
      .map(([kind, group]) => [kind, group.spans])
  );
}

export interface WindowSpec {
  leadMs: number;
  minMs: number;
  maxMs: number;
}

export function timelineWindow(
  spans: readonly TimelineSpan[],
  { now, zone }: FrameClock,
  { leadMs, minMs, maxMs }: WindowSpec
): TimeWindow {
  const latest = Math.max(now, ...spans.map((span) => span.atMs));
  const toMs = clamp(nextDay(dayStart(latest, zone), zone), now + minMs, now + maxMs);
  return { fromMs: now - leadMs, toMs };
}

function timeline(
  input: ChartInput,
  spec: WindowSpec,
  maxLanes: number,
  maxTicks: number
): TimelineChartModel {
  const { t, now, zone } = input;
  const groups = [...timelineSpans(input.timelineItems ?? input.items, now - spec.leadMs)];
  const shown = new Map(groups.slice(0, maxLanes));
  const window = timelineWindow([...shown.values()].flat(), input, spec);
  const order = [...shown.keys()];
  const lanes = packLanes(shown, window, MAX_LANE_ROWS).sort(
    (a, b) => order.indexOf(a.key) - order.indexOf(b.key)
  );
  const ahead = lanes.reduce((sum, lane) => sum + marksAhead(lane.marks, now, window), 0);
  const droppedLanes = groups.length - shown.size;
  const beyond = [...shown.values()]
    .flat()
    .filter((span) => (span.startMs ?? span.atMs) > window.toMs).length;
  return {
    kind: 'timeline',
    ...timelineFrame(input, window, maxTicks),
    lanes: lanes.map((lane) => ({
      key: lane.key,
      label: t(KIND_LABEL[lane.key]),
      color: lane.key,
      rows: lane.rows,
      marks: lane.marks,
      ...laneMore(t, lane.hidden),
    })),
    ...(droppedLanes > 0
      ? { moreLanes: t(`${C}.timeline.moreLanes`, { count: droppedLanes }) }
      : {}),
    note: t(`${C}.timeline.${beyond > 0 ? 'noteBeyond' : 'note'}`, {
      date: formatMonthDay(new Date(dayStart(window.toMs - 1, zone)), zone),
      count: beyond,
    }),
    summary: t(`${C}.timeline.summary`, {
      count: ahead,
      days: windowDays(window, now),
      lanes: lanes.length,
    }),
  };
}

export function comingUpCharts(input: ChartInput): Partial<Record<WidgetSize, ChartModel>> {
  return {
    S: ring(input),
    M: agenda(input),
    L: timeline(input, { leadMs: 2 * HOUR_MS, minMs: 2 * DAY_MS, maxMs: 7 * DAY_MS }, 7, 7),
    F: timeline(input, { leadMs: 6 * HOUR_MS, minMs: 7 * DAY_MS, maxMs: 14 * DAY_MS }, 10, 14),
  };
}
