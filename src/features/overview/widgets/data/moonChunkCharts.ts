import type { DeadlineSeverity } from '@/engine/character/severity';
import { dayStart } from '@/engine/localDay';
import { spanProgress, type TimelineSpan } from '@/engine/timeline';
import { DAY_MS, HOUR_MS } from '@/lib/age';
import { countdownLead, formatCountdown } from '@/lib/duration';
import { formatCalendarTimestamp, formatMonthDay } from '@/lib/timestamp';
import type { Translate } from '@/lib/translate';
import type {
  AgendaChartModel,
  ChartModel,
  RingChartModel,
  TimelineChartModel,
} from '../charts/types';
import type { WidgetSize } from '../kinds';
import { sizeLadder } from './builderKit';
import { timelineWindow, type WindowSpec } from './comingUpCharts';
import { capLanes, dayLabel, entityLanes, type EntityLane, type FrameClock } from './timelineFrame';
import type { TableModel } from './types';

const M = 'overview.widgets.moonChunks.chart';
const MAX_LANE_ROWS = 2;

export interface ChunkClock {
  key: string;
  name: string;
  corp?: string;
  startMs?: number;
  arrivalMs: number;
  decayMs: number;
  tone: DeadlineSeverity;
}

interface ChunkChartInput extends FrameClock {
  chunks: readonly ChunkClock[];
}

const arrived = (chunk: ChunkClock, now: number) => now >= chunk.arrivalMs;
const deadlineOf = (chunk: ChunkClock, now: number) =>
  arrived(chunk, now) ? chunk.decayMs : chunk.arrivalMs;
const named = (chunk: ChunkClock) => (chunk.corp ? `${chunk.corp} · ${chunk.name}` : chunk.name);

function ring({ t, now, chunks }: ChunkChartInput): RingChartModel | undefined {
  const pending = chunks.filter((chunk) => !arrived(chunk, now));
  const next = pending.sort((a, b) => a.arrivalMs - b.arrivalMs)[0];
  const ready = [...chunks].sort((a, b) => a.decayMs - b.decayMs)[0];
  const chunk = next ?? ready;
  if (!chunk) return undefined;
  const progress = next
    ? spanProgress({ atMs: next.arrivalMs, startMs: next.startMs }, now)
    : spanProgress({ atMs: chunk.decayMs, startMs: chunk.arrivalMs }, now);
  const basis = next ? progress.basis : 'ready';
  return {
    kind: 'ring',
    fraction: progress.fraction,
    color: 'moonChunk',
    centre: countdownLead((deadlineOf(chunk, now) - now) / 1000),
    lines: [named(chunk), t(`${M}.ring.${basis}`)],
    summary: t(`${M}.ring.summary.${basis}`, {
      name: named(chunk),
      when: formatCountdown((deadlineOf(chunk, now) - now) / 1000),
      percent: Math.floor(progress.fraction * 100),
    }),
  };
}

function agenda(input: ChunkChartInput): AgendaChartModel {
  const { t, now, zone, chunks } = input;
  const days = new Map<number, AgendaChartModel['days'][number]>();
  const ordered = [...chunks].sort((a, b) => deadlineOf(a, now) - deadlineOf(b, now));
  for (const chunk of ordered) {
    const at = deadlineOf(chunk, now);
    const day = dayStart(at, zone);
    const group = days.get(day) ?? { key: String(day), label: dayLabel(day, input), rows: [] };
    group.rows.push({
      key: chunk.key,
      label: arrived(chunk, now) ? t(`${M}.agenda.ready`, { name: named(chunk) }) : named(chunk),
      when: formatCountdown((at - now) / 1000),
      clock: 'moonChunk',
      tone: chunk.tone,
    });
    days.set(day, group);
  }
  return {
    kind: 'agenda',
    days: [...days.values()],
    summary: t(`${M}.agenda.summary`, { count: chunks.length }),
  };
}

function chunkSpan(t: Translate, chunk: ChunkClock, now: number): TimelineSpan {
  const key = chunk.key;
  if (arrived(chunk, now)) {
    return { key, label: t(`${M}.timeline.autoFracture`), atMs: chunk.decayMs };
  }
  return chunk.startMs !== undefined && chunk.startMs < chunk.arrivalMs
    ? { key, label: t(`${M}.timeline.extracting`), atMs: chunk.arrivalMs, startMs: chunk.startMs }
    : { key, label: t(`${M}.timeline.arrives`), atMs: chunk.arrivalMs };
}

function timeline(
  input: ChunkChartInput,
  spec: WindowSpec,
  maxLanes: number
): TimelineChartModel | undefined {
  const { t, now, zone, chunks } = input;
  const lanes: EntityLane[] = [...chunks]
    .sort((a, b) => deadlineOf(a, now) - deadlineOf(b, now))
    .map((chunk) => ({
      key: chunk.key,
      label: chunk.name,
      spans: [chunkSpan(t, chunk, now)],
      ...(chunk.corp ? { detail: chunk.corp } : {}),
    }));
  if (lanes.length === 0) return undefined;
  const shown = capLanes(lanes, maxLanes).shown.flatMap((lane) => lane.spans);
  const window = timelineWindow(shown, input, spec);
  return entityLanes(input, window, {
    lanes,
    maxLanes,
    maxRows: MAX_LANE_ROWS,
    color: 'moonChunk',
    note: t(`${M}.timeline.note`, {
      date: formatMonthDay(new Date(dayStart(window.toMs - 1, zone)), zone),
    }),
    moreLanes: (count) => t(`${M}.timeline.moreLanes`, { count }),
    summary: ({ ahead, shown: refineries, days }) =>
      t(`${M}.timeline.summary`, { count: ahead, days, refineries }),
  });
}

export function moonChunkCharts(
  input: ChunkChartInput
): Partial<Record<WidgetSize, ChartModel>> | undefined {
  if (input.chunks.length === 0) return undefined;
  return sizeLadder({
    S: ring(input),
    M: agenda(input),
    L: timeline(input, { leadMs: 2 * HOUR_MS, minMs: 2 * DAY_MS }, 7),
    F: timeline(input, { leadMs: 6 * HOUR_MS, minMs: 7 * DAY_MS }, 10),
  });
}

const eveTime = (ms: number) => formatCalendarTimestamp(new Date(ms), 'UTC');

function cycleText(t: Translate, now: number, chunk: ChunkClock): string {
  if (chunk.startMs === undefined || chunk.startMs >= chunk.arrivalMs)
    return t(`${M}.below.noStart`);
  const progress = spanProgress({ atMs: chunk.arrivalMs, startMs: chunk.startMs }, now);
  return t(`${M}.below.cycle`, {
    percent: Math.floor(progress.fraction * 100),
    days: Math.round((chunk.arrivalMs - chunk.startMs) / DAY_MS),
  });
}

export function chunkCycleTable(
  t: Translate,
  now: number,
  chunks: readonly ChunkClock[]
): TableModel {
  const corp = chunks.some((chunk) => chunk.corp);
  return {
    columns: [
      { key: 'drill', label: t('overview.widgets.moonChunks.col.drill'), priority: 0 },
      ...(corp
        ? [{ key: 'corp', label: t('overview.widgets.moonChunks.col.corp'), priority: 4 }]
        : []),
      { key: 'arrives', label: t(`${M}.below.arrives`), align: 'end' as const, priority: 1 },
      { key: 'fracture', label: t(`${M}.below.fracture`), align: 'end' as const, priority: 2 },
      { key: 'cycle', label: t(`${M}.below.extraction`), align: 'end' as const, priority: 3 },
    ],
    rows: chunks.map((chunk) => ({
      key: chunk.key,
      cells: [
        chunk.name,
        ...(corp ? [chunk.corp ?? ''] : []),
        eveTime(chunk.arrivalMs),
        eveTime(chunk.decayMs),
        cycleText(t, now, chunk),
      ],
      tone: chunk.tone,
    })),
  };
}
