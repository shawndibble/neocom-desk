import type { CharacterBoardItemKind } from '@/engine/character/board';
import type { CorpBoardItem, CorpBoardItemKind } from '@/engine/corp/board';
import { dayStart } from '@/engine/localDay';
import {
  packLanes,
  spanInWindow,
  spanProgress,
  type TimelineSpan,
  type TimeWindow,
} from '@/engine/timeline';
import { DAY_MS, HOUR_MS } from '@/lib/age';
import { countdownLead } from '@/lib/duration';
import { formatMonthDay } from '@/lib/timestamp';
import type {
  AgendaChartModel,
  ChartModel,
  RingChartModel,
  TimelineChartModel,
} from '../charts/types';
import type { WidgetSize } from '../kinds';
import { joinNotes, sizeLadder } from './builderKit';
import { timelineWindow, type WindowSpec } from './comingUpCharts';
import {
  dayLabel,
  laneMore,
  marksAhead,
  timelineFrame,
  windowDays,
  type FrameClock,
} from './timelineFrame';

const D = 'overview.widgets.corpDeadlines.chart';
const RING = 'overview.widgets.comingUp.chart.ring';
const MAX_LANE_ROWS = 3;

const CLOCK_OF: Record<CorpBoardItemKind, CharacterBoardItemKind> = {
  structureTimer: 'structureTimer',
  sovRaid: 'skyhookRaid',
  structureFuel: 'structureFuel',
  sovHubFuel: 'structureFuel',
  moonExtraction: 'moonChunk',
  jobDelivery: 'corpJob',
  serviceOffline: 'structureTimer',
};

interface DeadlineChartInput extends FrameClock {
  items: readonly CorpBoardItem[];
  labelOf: (item: CorpBoardItem) => string;
  whatOf: (item: CorpBoardItem) => string;
  whenOf: (item: CorpBoardItem) => string;
}

interface CappedSpec extends WindowSpec {
  capMs: number;
  maxLanes: number;
  maxTicks: number;
}

function ring({ t, now, items, labelOf }: DeadlineChartInput): RingChartModel | undefined {
  const next = items.find((item) => item.timing === 'timed' && (item.deadlineMs ?? 0) > now);
  if (!next || next.deadlineMs === null) return undefined;
  const progress = spanProgress({ atMs: next.deadlineMs }, now);
  const kind = t(`${D}.lane.${next.kind}`);
  return {
    kind: 'ring',
    fraction: progress.fraction,
    color: CLOCK_OF[next.kind],
    centre: countdownLead((next.deadlineMs - now) / 1000),
    lines: [kind, t(`${RING}.${progress.basis}`)],
    summary: t(`${RING}.summary.${progress.basis}`, {
      subject: labelOf(next),
      kind,
      percent: Math.floor(progress.fraction * 100),
    }),
  };
}

function agenda(input: DeadlineChartInput): AgendaChartModel {
  const { t, now, zone, items, labelOf, whatOf, whenOf } = input;
  const days = new Map<number, AgendaChartModel['days'][number]>();
  for (const item of items) {
    const day = dayStart(Math.max(item.deadlineMs ?? now, now), zone);
    const group = days.get(day) ?? { key: String(day), label: dayLabel(day, input), rows: [] };
    group.rows.push({
      key: item.id,
      label: `${labelOf(item)} · ${whatOf(item)}`,
      when: whenOf(item),
      clock: CLOCK_OF[item.kind],
      tone: item.severity,
    });
    days.set(day, group);
  }
  return {
    kind: 'agenda',
    days: [...days.values()].sort((a, b) => Number(a.key) - Number(b.key)),
    summary: t('overview.widgets.comingUp.chart.agenda.summary', { count: items.length }),
  };
}

function spanOf(item: CorpBoardItem, label: string): TimelineSpan | undefined {
  if (item.timing !== 'timed' || item.deadlineMs === null) return undefined;
  return { key: item.id, label, atMs: item.deadlineMs };
}

function kindSpans(input: DeadlineChartInput): Map<CorpBoardItemKind, TimelineSpan[]> {
  const groups = new Map<CorpBoardItemKind, TimelineSpan[]>();
  for (const item of input.items) {
    const span = spanOf(item, input.labelOf(item));
    if (!span) continue;
    groups.set(item.kind, [...(groups.get(item.kind) ?? []), span]);
  }
  return groups;
}

function cappedWindow(
  spans: readonly TimelineSpan[],
  input: DeadlineChartInput,
  spec: CappedSpec
): TimeWindow {
  const open = timelineWindow(spans, input, spec);
  return { ...open, toMs: Math.min(open.toMs, input.now + spec.capMs) };
}

function timeline(input: DeadlineChartInput, spec: CappedSpec): TimelineChartModel | undefined {
  const { t, now, zone } = input;
  const groups = kindSpans(input);
  const all = [...groups.values()].flat();
  const window = cappedWindow(all, input, spec);
  const soonest = (kind: CorpBoardItemKind) =>
    Math.min(
      ...input.items.filter((item) => item.kind === kind).map((item) => item.deadlineMs ?? now)
    );
  const packed = packLanes(groups, window, MAX_LANE_ROWS).sort(
    (a, b) => soonest(a.key) - soonest(b.key)
  );
  if (packed.length === 0) return undefined;
  const lanes = packed.slice(0, spec.maxLanes);
  const later = input.items.filter((item) => {
    const span = spanOf(item, '');
    return !span || !spanInWindow(span, window);
  }).length;
  const ahead = lanes.reduce((sum, lane) => sum + marksAhead(lane.marks, now, window), 0);
  return {
    kind: 'timeline',
    ...timelineFrame(input, window, spec.maxTicks),
    lanes: lanes.map((lane) => ({
      key: lane.key,
      label: t(`${D}.lane.${lane.key}`),
      color: CLOCK_OF[lane.key],
      rows: lane.rows,
      marks: lane.marks,
      ...laneMore(t, lane.hidden),
    })),
    ...(packed.length > lanes.length
      ? { moreLanes: t(`${D}.timeline.moreLanes`, { count: packed.length - lanes.length }) }
      : {}),
    note: joinNotes(
      t(`${D}.timeline.note`, {
        date: formatMonthDay(new Date(dayStart(window.toMs - 1, zone)), zone),
      }),
      later > 0 && t(`${D}.timeline.later`, { count: later })
    ),
    summary: t(`${D}.timeline.summary`, {
      count: ahead,
      days: windowDays(window, now),
      lanes: lanes.length,
    }),
  };
}

export function corpDeadlineCharts(
  input: DeadlineChartInput
): Partial<Record<WidgetSize, ChartModel>> | undefined {
  if (input.items.length === 0) return undefined;
  const list = agenda(input);
  return sizeLadder({
    S: ring(input),
    M: list,
    L:
      timeline(input, {
        leadMs: 2 * HOUR_MS,
        minMs: 2 * DAY_MS,
        capMs: 7 * DAY_MS,
        maxLanes: 7,
        maxTicks: 7,
      }) ?? list,
    F:
      timeline(input, {
        leadMs: 6 * HOUR_MS,
        minMs: 7 * DAY_MS,
        capMs: 14 * DAY_MS,
        maxLanes: 10,
        maxTicks: 14,
      }) ?? list,
  });
}
