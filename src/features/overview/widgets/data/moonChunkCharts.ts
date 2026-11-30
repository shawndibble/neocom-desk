import type { DeadlineSeverity } from '@/engine/character/severity';
import {
  extractionStatus,
  fractureAndExpiry,
  type Extraction,
  type ExtractionState,
} from '@/engine/corpTaxBook/extraction';
import { dayStart } from '@/engine/localDay';
import { spanProgress } from '@/engine/timeline';
import { DAY_MS, HOUR_MS } from '@/lib/age';
import { countdownLead, formatCountdown } from '@/lib/duration';
import { formatCalendarTimestamp, formatMonthDay, formatTimeOfDay } from '@/lib/timestamp';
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

const M = 'widgetCharts.moonChunks';
const MAX_LANE_ROWS = 2;
const DRILL_PX = 96;
const TIME_PX = 120;

export interface ChunkClock {
  key: string;
  name: string;
  corp?: string;
  startMs?: number;
  arrivalMs: number;
  decayMs: number;
  laserMs?: number;
  expiryHours?: number;
  fullyMinedMs?: number;
  tone: DeadlineSeverity;
}

interface ChunkChartInput extends FrameClock {
  chunks: readonly ChunkClock[];
}

export interface Belt {
  state: ExtractionState;
  endMs: number;
  fullyMined: boolean;
}

const iso = (ms: number) => new Date(ms).toISOString();

export function chunkBelt(chunk: ChunkClock, now: number): Belt {
  const extraction: Extraction = {
    id: chunk.key,
    structureId: 0,
    moonId: 0,
    startedAt: iso(chunk.startMs ?? chunk.arrivalMs),
    chunkArrivalAt: iso(chunk.arrivalMs),
    naturalDecayAt: iso(chunk.decayMs),
    ...(chunk.laserMs === undefined ? {} : { laserFiredAt: iso(chunk.laserMs) }),
  };
  const status = extractionStatus(extraction, iso(now), {
    ...(chunk.expiryHours === undefined ? {} : { expiryHours: chunk.expiryHours }),
    ...(chunk.fullyMinedMs === undefined ? {} : { fullyMinedAt: iso(chunk.fullyMinedMs) }),
  });
  const planned = fractureAndExpiry(extraction, chunk.expiryHours);
  const endMs = status.expiresAt === undefined ? planned.expiresAt : Date.parse(status.expiresAt);
  return {
    state: status.state,
    endMs,
    fullyMined: endMs < planned.expiresAt,
  };
}

export const beltMinable = ({ state }: Belt) => state === 'ready' || state === 'fractured';

interface Placed {
  chunk: ChunkClock;
  belt: Belt;
}

const place = (chunks: readonly ChunkClock[], now: number): Placed[] =>
  chunks.map((chunk) => ({ chunk, belt: chunkBelt(chunk, now) }));
const deadlineOf = ({ chunk, belt }: Placed) =>
  beltMinable(belt) || belt.state === 'expired' ? belt.endMs : chunk.arrivalMs;
const byDeadline = (a: Placed, b: Placed) => deadlineOf(a) - deadlineOf(b);
const named = (chunk: ChunkClock) => (chunk.corp ? `${chunk.corp} · ${chunk.name}` : chunk.name);

function ring({ t, now, chunks }: ChunkChartInput): RingChartModel | undefined {
  const placed = place(chunks, now);
  const minable = placed.filter(({ belt }) => beltMinable(belt)).sort(byDeadline)[0];
  const next = placed.filter(({ belt }) => belt.state === 'extracting').sort(byDeadline)[0];
  const shown = minable ?? next;
  if (!shown) return undefined;
  const { chunk, belt } = shown;
  const progress = minable
    ? spanProgress({ atMs: belt.endMs, startMs: chunk.arrivalMs }, now)
    : spanProgress({ atMs: chunk.arrivalMs, startMs: chunk.startMs }, now);
  const basis = minable ? 'minable' : progress.basis;
  const left = (deadlineOf(shown) - now) / 1000;
  return {
    kind: 'ring',
    fraction: progress.fraction,
    color: 'moonChunk',
    centre: countdownLead(left),
    lines: [named(chunk), t(`${M}.ring.${basis}`)],
    summary: t(`${M}.ring.summary.${basis}`, {
      name: named(chunk),
      when: formatCountdown(left),
      percent: Math.floor(progress.fraction * 100),
    }),
  };
}

function agenda(input: ChunkChartInput): AgendaChartModel {
  const { t, now, zone, chunks } = input;
  const days = new Map<number, AgendaChartModel['days'][number]>();
  const ordered = place(chunks, now)
    .filter(({ belt }) => belt.state === 'extracting' || beltMinable(belt))
    .sort(byDeadline);
  for (const placed of ordered) {
    const { chunk, belt } = placed;
    const at = deadlineOf(placed);
    const day = dayStart(at, zone);
    const group = days.get(day) ?? { key: String(day), label: dayLabel(day, input), rows: [] };
    group.rows.push({
      key: chunk.key,
      label: beltMinable(belt)
        ? t(`${M}.agenda.minable`, {
            name: named(chunk),
            time: formatTimeOfDay(new Date(at), zone),
          })
        : named(chunk),
      when: formatCountdown((at - now) / 1000),
      clock: 'moonChunk',
      tone: chunk.tone,
    });
    days.set(day, group);
  }
  return {
    kind: 'agenda',
    days: [...days.values()],
    summary: t(`${M}.agenda.summary`, { count: ordered.length }),
  };
}

function chunkSpans(t: Translate, { chunk, belt }: Placed): EntityLane['spans'] {
  const key = chunk.key;
  const extracting =
    chunk.startMs !== undefined && chunk.startMs < chunk.arrivalMs
      ? {
          key: `${key}:extracting`,
          label: t(`${M}.timeline.extracting`),
          atMs: chunk.arrivalMs,
          startMs: chunk.startMs,
        }
      : { key: `${key}:arrives`, label: t(`${M}.timeline.arrives`), atMs: chunk.arrivalMs };
  if (belt.endMs <= chunk.arrivalMs) return [extracting];
  return [
    extracting,
    {
      key: `${key}:minable`,
      label: t(`${M}.timeline.minable`),
      atMs: belt.endMs,
      startMs: chunk.arrivalMs,
      color: 'success',
    },
  ];
}

function timeline(
  input: ChunkChartInput,
  spec: WindowSpec,
  maxLanes: number
): TimelineChartModel | undefined {
  const { t, now, zone, chunks } = input;
  const lanes: EntityLane[] = place(chunks, now)
    .sort(byDeadline)
    .map((placed) => ({
      key: placed.chunk.key,
      label: placed.chunk.name,
      spans: chunkSpans(t, placed),
      ...(placed.chunk.corp ? { detail: placed.chunk.corp } : {}),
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

function expiryText(t: Translate, now: number, chunk: ChunkClock): string {
  const belt = chunkBelt(chunk, now);
  const time = eveTime(belt.endMs);
  return belt.fullyMined ? t(`${M}.below.fullyMined`, { time }) : time;
}

export function chunkCycleTable(
  t: Translate,
  now: number,
  chunks: readonly ChunkClock[]
): TableModel {
  const corp = chunks.some((chunk) => chunk.corp);
  return {
    fitWidth: true,
    columns: [
      {
        key: 'drill',
        label: t('overview.widgets.moonChunks.col.drill'),
        priority: 0,
        minWidth: DRILL_PX,
      },
      ...(corp
        ? [{ key: 'corp', label: t('overview.widgets.moonChunks.col.corp'), priority: 5 }]
        : []),
      {
        key: 'arrives',
        label: t(`${M}.below.arrives`),
        align: 'end' as const,
        priority: 1,
        minWidth: TIME_PX,
      },
      {
        key: 'fracture',
        label: t(`${M}.below.fracture`),
        align: 'end' as const,
        priority: 3,
        minWidth: TIME_PX,
      },
      {
        key: 'expires',
        label: t(`${M}.below.expires`),
        align: 'end' as const,
        priority: 2,
        minWidth: TIME_PX,
      },
      { key: 'cycle', label: t(`${M}.below.extraction`), align: 'end' as const, priority: 4 },
    ],
    rows: chunks.map((chunk) => ({
      key: chunk.key,
      cells: [
        chunk.name,
        ...(corp ? [chunk.corp ?? ''] : []),
        eveTime(chunk.arrivalMs),
        eveTime(chunk.decayMs),
        expiryText(t, now, chunk),
        cycleText(t, now, chunk),
      ],
      tone: chunk.tone,
    })),
  };
}
